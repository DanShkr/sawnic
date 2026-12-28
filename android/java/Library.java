package space.sawn.sawnic;

import android.content.*;
import android.net.*;
import android.security.keystore.*;
import android.util.Base64;
import org.json.*;
import java.io.*;
import java.net.*;
import java.nio.file.*;
import java.security.*;
import java.util.*;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import static java.nio.charset.StandardCharsets.UTF_8;

final class Library {
    static volatile Library active;
    final Context context;
    final String server,user;
    private final String password;
    final File folder;
    final SharedPreferences prefs;
    final AudioOutput output=new AudioOutput();
    volatile Map<String,JSONObject> tracks = Collections.emptyMap();
    volatile boolean offline;
    private static final String KEY = "sawnic.session";
    private static final SecureRandom rng = new SecureRandom();

    Library(Context context, JSONObject login) throws Exception {
        this.context = context.getApplicationContext();
        server = login.getString("server").trim().replaceAll("/+$","");
        user = login.getString("user").trim();
        password = login.getString("password");
        URI uri = new URI(server);
        boolean local = "127.0.0.1".equals(uri.getHost()) || "localhost".equals(uri.getHost());
        if (uri.getHost()==null || uri.getRawUserInfo()!=null || uri.getQuery()!=null ||
            uri.getFragment()!=null || user.isEmpty() || password.isEmpty() ||
            !("https".equals(uri.getScheme()) || (local && "http".equals(uri.getScheme()))))
            throw new IOException("address");
        String profile = digest("SHA-256",server+"\n"+user);
        folder = new File(context.getFilesDir(),profile);
        prefs = context.getSharedPreferences(profile,0);
        if (!folder.isDirectory() && !folder.mkdirs()) throw new IOException();
    }

    private static SecretKey sessionKey() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (store.containsAlias(KEY)) return (SecretKey)store.getKey(KEY,null);
        KeyGenerator generator = KeyGenerator.getInstance("AES","AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(KEY, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return generator.generateKey();
    }
    static void remember(Context context, JSONObject login) throws Exception {
        SharedPreferences.Editor edit = context.getSharedPreferences("login",0).edit().clear();
        if (login!=null) {
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, sessionKey());
            edit.putString("data",Base64.encodeToString(c.doFinal(login.toString().getBytes(UTF_8)),Base64.NO_WRAP));
            edit.putString("iv",Base64.encodeToString(c.getIV(),Base64.NO_WRAP));
        }
        if(!edit.commit())throw new IOException();
    }
    static Library restore(Context context) throws Exception {
        SharedPreferences saved = context.getSharedPreferences("login",0);
        if(!saved.contains("data"))return null;
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE,sessionKey(),new GCMParameterSpec(128,Base64.decode(saved.getString("iv",""),0)));
        return new Library(context,new JSONObject(new String(c.doFinal(Base64.decode(saved.getString("data",""),0)),UTF_8)));
    }
    private static String hex(byte[] bytes) {
        StringBuilder s = new StringBuilder();
        for(byte b:bytes)s.append(Integer.toHexString(256+(b&255)).substring(1));
        return s.toString();
    }
    private static String digest(String alg,String s)throws Exception{
        return hex(MessageDigest.getInstance(alg).digest(s.getBytes(UTF_8)));
    }
    private String params(String... args) throws Exception {
        byte[] bytes = new byte[16]; rng.nextBytes(bytes);
        String salt=hex(bytes);
        Uri.Builder b=new Uri.Builder().appendQueryParameter("u",user).appendQueryParameter("s",salt)
            .appendQueryParameter("t",digest("MD5",password+salt)).appendQueryParameter("c","Sawnic")
            .appendQueryParameter("v","1.16.1").appendQueryParameter("f","json");
        for(int i=0;i<args.length;i+=2)b.appendQueryParameter(args[i],args[i+1]);
        return b.build().getEncodedQuery();
    }
    private String endpoint(String route){return server+"/rest/"+route+".view";}
    private HttpURLConnection open(String url)throws Exception{
        HttpURLConnection conn=(HttpURLConnection)new URL(url).openConnection();
        conn.setConnectTimeout(6000);conn.setReadTimeout(20000);
        conn.setInstanceFollowRedirects(false);
        return conn;
    }
    private static byte[] read(InputStream input,int limit) throws IOException {
        try(InputStream in=input;ByteArrayOutputStream o=new ByteArrayOutputStream()){
            byte[] buf=new byte[16384];int n;
            while((n=in.read(buf))!=-1){
                if(o.size()+n>limit)throw new IOException();
                o.write(buf,0,n);
            }
            return o.toByteArray();
        }
    }
    JSONObject api(String route,String... args)throws Exception{
        HttpURLConnection c=open(endpoint(route));
        try{
            byte[] body=params(args).getBytes(UTF_8);
            c.setRequestMethod("POST");c.setDoOutput(true);
            c.setRequestProperty("Content-Type","application/x-www-form-urlencoded");
            c.setFixedLengthStreamingMode(body.length);
            try(OutputStream out=c.getOutputStream()){out.write(body);}
            if(c.getResponseCode()!=200)throw new IOException();
            JSONObject r=new JSONObject(new String(read(c.getInputStream(),16000000),UTF_8)).getJSONObject("subsonic-response");
            if(!"ok".equals(r.optString("status"))){
                JSONObject error=r.optJSONObject("error");
                int code=error==null?0:error.optInt("code");
                throw new IOException(code==40||code==41||code==44?"login":"api");
            }
            return r;
        }finally{c.disconnect();}
    }
    JSONArray lyrics(String id)throws Exception{
        JSONObject song=tracks.get(id);
        if(song==null||offline)throw new IOException();
        try{
            JSONObject list=api("getLyricsBySongId","id",id).optJSONObject("lyricsList");
            JSONArray lines=list==null?null:list.optJSONArray("structuredLyrics");
            if(lines!=null&&lines.length()>0)return lines;
        }catch(IOException e){
            if(!"api".equals(e.getMessage()))throw e;
        }
        try{
            JSONObject lyrics=api("getLyrics","artist",song.optString("artist"),"title",song.optString("name")).optJSONObject("lyrics");
            if(lyrics!=null&&!lyrics.isNull("value")){
                JSONObject line=new JSONObject().put("value",lyrics.optString("value"));
                return new JSONArray().put(new JSONObject().put("line",new JSONArray().put(line)));
            }
        }catch(IOException e){
            if(!"api".equals(e.getMessage()))throw e;
        }
        return new JSONArray();
    }
    private JSONObject track(JSONObject t)throws Exception{
        String id=t.getString("id");
        return new JSONObject().put("remote",id).put("name",t.optString("title",id))
            .put("artist",t.optString("artist","—")).put("artistKey",t.optString("artistId",null))
            .put("albumArtist",t.isNull("albumArtist")?null:t.optString("albumArtist"))
            .put("albumId",t.isNull("albumId")?null:t.optString("albumId"))
            .put("album",t.optString("album","—")).put("albumKey",t.isNull("albumId")?null:t.optString("albumId"))
            .put("cover",t.optString("coverArt",t.optString("albumId",""))).put("genre",t.optString("genre",""))
            .put("seconds",t.optInt("duration")).put("number",t.optInt("track")).put("disc",t.optInt("discNumber"))
            .put("year",t.optInt("year")).put("played",t.optString("played","")).put("plays",t.optInt("playCount"))
            .put("added",t.optString("created","")).put("liked",t.isNull("starred")?"":t.optString("starred"));
    }
    File file(String id)throws Exception{return new File(folder,digest("SHA-256",id));}
    // Keep one representative track per album, scoped to this server and user.
    JSONArray history(){
        try{return new JSONArray(prefs.getString("recentAlbums","[]"));}
        catch(JSONException e){return new JSONArray();}
    }
    void played(JSONObject song){
        String id=song.optString("remote"), album=song.optString("albumKey");
        JSONArray before=history(),next=new JSONArray().put(id);
        if(id.equals(before.optString(0)))return;
        for(int i=0;i<before.length()&&next.length()<80;i++){
            String old=before.optString(i);
            JSONObject t=tracks.get(old);
            if(!old.equals(id)&&(album.isEmpty()||t==null||!album.equals(t.optString("albumKey"))))next.put(old);
        }
        prefs.edit().putString("recentAlbums",next.toString()).apply();
    }
    JSONObject library(boolean allowOffline)throws Exception{
        Map<String,JSONObject> result=new LinkedHashMap<>();
        JSONArray playlists=new JSONArray(), saved=new JSONArray(), favIds=null;
        JSONArray recentAlbums=new JSONArray(),starredAlbums=new JSONArray();
        boolean disconnected=false;
        try{
            for(int offset=0;;){
                JSONObject response=api("search3","query","","songCount","500","songOffset",""+offset,"artistCount","0","albumCount","0");
                JSONObject page=response.optJSONObject("searchResult3");
                JSONArray songs=page==null?null:page.optJSONArray("song");
                if(songs==null||songs.length()==0)break;
                int before=result.size();
                for(int i=0;i<songs.length();i++){
                    JSONObject t=track(songs.getJSONObject(i));
                    result.put(t.getString("remote"),t);
                }
                if(before==result.size())break;
                offset+=songs.length();
            }
            try{
                JSONObject starred=api("getStarred2").getJSONObject("starred2");
                JSONArray albums=starred.optJSONArray("album");
                if(albums!=null)for(int i=0;i<albums.length();i++)starredAlbums.put(albums.getJSONObject(i).getString("id"));
                JSONArray stars=starred.optJSONArray("song");
                if(stars!=null){
                    favIds=new JSONArray();
                    for(int i=0;i<stars.length();i++)favIds.put(stars.getJSONObject(i).getString("id"));
                }
            }catch(Exception ignored){}
            try{
                JSONArray recent=api("getAlbumList2","type","recent","size","100").getJSONObject("albumList2").optJSONArray("album");
                if(recent!=null)for(int i=0;i<recent.length();i++)recentAlbums.put(recent.getJSONObject(i).getString("id"));
            }catch(Exception ignored){}
            try{
                JSONArray lists=api("getPlaylists").getJSONObject("playlists").optJSONArray("playlist");
                if(lists!=null)for(int i=0;i<lists.length();i++){
                    JSONObject l=lists.getJSONObject(i);
                    playlists.put(new JSONObject().put("key",l.getString("id")).put("title",l.getString("name")).put("count",l.optInt("songCount")));
                }
            }catch(Exception ignored){}
        }catch(Exception e){
            if(!allowOffline||"login".equals(e.getMessage()))throw e;
            result.clear();disconnected=true;
        }
        File[] files=folder.listFiles((d,name)->name.endsWith(".json"));
        if(files!=null)for(File f:files)try{
            JSONObject t=new JSONObject(new String(Files.readAllBytes(f.toPath()),UTF_8));
            String id=t.getString("remote");
            if(file(id).length()>0){result.putIfAbsent(id,t);saved.put(id);}
        }catch(Exception ignored){}
        if(result.isEmpty())throw new IOException(disconnected?"offline":"empty");
        tracks=result;offline=disconnected;
        return new JSONObject().put("user",user).put("server",server).put("downloads",saved).put("offline",offline)
            .put("recentAlbums",recentAlbums).put("localHistory",history()).put("starredAlbums",starredAlbums)
            .put("favIds",favIds).put("tracks",new JSONArray(result.values())).put("playlists",playlists)
            .put("wifi",prefs.getInt("wifi",0)).put("cell",prefs.getInt("cell",128));
    }
    String stream(String id,boolean fallback)throws Exception{
        File local=file(id);
        if(!fallback&&local.length()>0)return local.getAbsolutePath();
        ConnectivityManager manager=context.getSystemService(ConnectivityManager.class);
        NetworkCapabilities caps=manager.getNetworkCapabilities(manager.getActiveNetwork());
        boolean wifi=caps!=null && (caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)||caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET));
        int rate=prefs.getInt(wifi?"wifi":"cell",wifi?0:128);
        if(fallback&&rate==0)rate=320;
        return endpoint("stream")+"?"+(rate>0?params("id",id,"format","mp3","maxBitRate",""+rate):params("id",id,"format","raw"));
    }
    void download(String id,boolean save)throws Exception{
        JSONObject t=tracks.get(id);
        if(t==null)throw new IOException();
        File audio=file(id),meta=new File(audio+".json"),part=new File(audio+".part");
        if(!save){
            Files.deleteIfExists(audio.toPath());Files.deleteIfExists(meta.toPath());return;
        }
        HttpURLConnection c=open(endpoint("stream")+"?"+params("id",id,"format","mp3","maxBitRate","320"));
        try{
            if(c.getResponseCode()!=200||c.getContentType()==null||!c.getContentType().matches("(?i)(audio/.*|application/(ogg|octet-stream).*|video/mp4.*)"))throw new IOException();
            try(InputStream in=c.getInputStream();FileOutputStream out=new FileOutputStream(part)){
                byte[] b=new byte[65536];int n;
                while((n=in.read(b))!=-1){if(active!=this)throw new IOException();out.write(b,0,n);}
            }
            if(part.length()==0||(c.getContentLengthLong()>0&&part.length()!=c.getContentLengthLong()))throw new IOException();
            Files.write(meta.toPath(),t.toString().getBytes(UTF_8));
            Files.move(part.toPath(),audio.toPath(),StandardCopyOption.REPLACE_EXISTING);
            String key=t.optString("cover");
            if(!key.isEmpty())try{
                File art=new File(folder,digest("SHA-256",key)+".cover");
                if(!art.exists())Files.write(art.toPath(),cover(key));
            }catch(Exception ignored){}
        }finally{c.disconnect();part.delete();}
    }
    byte[] cover(String id)throws Exception{
        if(id.isEmpty())throw new IOException();
        File art=new File(folder,digest("SHA-256",id)+".cover");
        if(art.length()>0)return Files.readAllBytes(art.toPath());
        if(offline)throw new IOException();
        HttpURLConnection c=open(endpoint("getCoverArt")+"?"+params("id",id,"size","440"));
        try{
            if(c.getResponseCode()!=200||c.getContentType()==null||!c.getContentType().startsWith("image/"))throw new IOException();
            return read(c.getInputStream(),4000000);
        }finally{c.disconnect();}
    }
}
