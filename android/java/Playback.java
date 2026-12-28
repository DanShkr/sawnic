package space.sawn.sawnic;

import android.app.*;
import android.content.*;
import android.media.*;
import android.graphics.*;
import java.util.concurrent.*;
import android.media.session.*;
import android.os.*;
import java.util.*;
import org.json.*;

public final class Playback extends Service {
    private static final String CHANNEL="listening";
    static Playback instance;
    static List<String> upcoming;
    private List<String> queue=Collections.emptyList();
    private int index;
    private Library library;
    private AudioManager manager;
    private AudioFocusRequest focus;
    private MediaSession session;
    private MediaPlayer player;
    private int queueVersion;
    boolean prefer(AudioDeviceInfo device){
        return player==null||library.output.prefer(player,device);
    }
    private boolean ready,playing,failed,foreground;
    private JSONObject track;
    private Bitmap art;
    private final ExecutorService pictures=Executors.newSingleThreadExecutor();
    private void updateArt(JSONObject song){
        art=null;
        Library current=library;
        pictures.execute(()->{
            try{
                byte[] bytes=current.cover(song.optString("cover"));
                BitmapFactory.Options opts=new BitmapFactory.Options();
                opts.inJustDecodeBounds=true;
                BitmapFactory.decodeByteArray(bytes,0,bytes.length,opts);
                if(opts.outWidth<=0||opts.outHeight<=0||opts.outWidth>2048||opts.outHeight>2048)return;
                opts.inJustDecodeBounds=false;
                Bitmap image=BitmapFactory.decodeByteArray(bytes,0,bytes.length,opts);
                handler.post(()->{if(instance==this&&track==song&&image!=null){art=image;publish();}});
            }catch(Exception ignored){}
        });
    }
    private final Handler handler=new Handler(Looper.getMainLooper());
    private final AudioAttributes attributes=new AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build();
    private final BroadcastReceiver unplug=new BroadcastReceiver(){
        @Override public void onReceive(Context c,Intent intent){pause();if(library!=null)library.output.disconnected(player);}
    };
    private Runnable removeModeListener;

    @Override public void onCreate(){
        super.onCreate();
        instance=this;
        getSystemService(NotificationManager.class).createNotificationChannel(
            new NotificationChannel(CHANNEL,"Sawnic",NotificationManager.IMPORTANCE_LOW));
        manager=getSystemService(AudioManager.class);
        focus=new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
            .setAudioAttributes(attributes).setWillPauseWhenDucked(true)
            .setOnAudioFocusChangeListener(change->{if(change<0)pause();},handler).build();
        IntentFilter filter=new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
        if(Build.VERSION.SDK_INT>=33)registerReceiver(unplug,filter,Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(unplug,filter);
        if(Build.VERSION.SDK_INT>=31)watchMode();
        session=new MediaSession(this,"Sawnic");
        session.setSessionActivity(open());
        session.setCallback(new MediaSession.Callback(){
            @Override public void onPlay(){resume();}
            @Override public void onPause(){pause();}
            @Override public void onSkipToPrevious(){skip(-1);}
            @Override public void onSkipToNext(){skip(1);}
            @Override public void onSeekTo(long ms){seek(ms);}
            @Override public void onStop(){stopSelf();}
        });
        session.setActive(true);
    }
    private void watchMode(){
        AudioManager.OnModeChangedListener listener=mode->{if(mode==AudioManager.MODE_RINGTONE||
            mode==AudioManager.MODE_IN_CALL||mode==AudioManager.MODE_IN_COMMUNICATION)pause();};
        manager.addOnModeChangedListener(getMainExecutor(),listener);
        removeModeListener=()->manager.removeOnModeChangedListener(listener);
    }
    @Override public IBinder onBind(Intent intent){return null;}
    @Override public int onStartCommand(Intent intent,int flags,int startId){
        if(intent==null||Library.active==null){stopSelf();return START_NOT_STICKY;}
        String action=intent.getAction();
        if("queue".equals(action)&&upcoming!=null){
            library=Library.active;
            queue=upcoming;upcoming=null;queueVersion++;
            index=intent.getIntExtra("index",0);
            start(false);
        }else if("pause".equals(action))pause();
        else if("play".equals(action))resume();
        else if("prev".equals(action))skip(-1);
        else if("next".equals(action))skip(1);
        else if("stop".equals(action))stopSelf();
        return START_NOT_STICKY;
    }
    private PendingIntent open(){
        return PendingIntent.getActivity(this,0,new Intent(this,MainActivity.class),PendingIntent.FLAG_IMMUTABLE);
    }
    private Notification.Action button(int icon,String action){
        Intent i=new Intent(this,Playback.class).setAction(action);
        return new Notification.Action.Builder(icon,action,
            PendingIntent.getService(this,0,i,PendingIntent.FLAG_IMMUTABLE)).build();
    }
    private long position(){return ready?Math.max(0,player.getCurrentPosition()):0;}
    private long duration(){return ready&&player.getDuration()>0?player.getDuration():track.optLong("seconds")*1000;}
    private void publish(){
        if(track==null)return;
        String title=track.optString("name"),artist=track.optString("artist");
        session.setMetadata(new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE,title).putString(MediaMetadata.METADATA_KEY_ARTIST,artist)
            .putString(MediaMetadata.METADATA_KEY_ALBUM,track.optString("album"))
            .putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART,art)
            .putLong(MediaMetadata.METADATA_KEY_DURATION,duration()).build());
        int state=playing?(ready?PlaybackState.STATE_PLAYING:PlaybackState.STATE_BUFFERING):PlaybackState.STATE_PAUSED;
        session.setPlaybackState(new PlaybackState.Builder()
            .setActions(PlaybackState.ACTION_PLAY|PlaybackState.ACTION_PAUSE|PlaybackState.ACTION_PLAY_PAUSE|
                PlaybackState.ACTION_SKIP_TO_PREVIOUS|PlaybackState.ACTION_SKIP_TO_NEXT|PlaybackState.ACTION_SEEK_TO|PlaybackState.ACTION_STOP)
            .setState(state,position(),playing&&ready?1:0).build());
        Notification note=new Notification.Builder(this,CHANNEL)
            .setContentTitle(title).setContentText(artist).setContentIntent(open())
            .setLargeIcon(art).setSmallIcon(android.R.drawable.ic_media_play).setVisibility(Notification.VISIBILITY_PUBLIC)
            .setOnlyAlertOnce(true).setShowWhen(false).setOngoing(playing)
            .setDeleteIntent(PendingIntent.getService(this,0,new Intent(this,Playback.class).setAction("stop"),PendingIntent.FLAG_IMMUTABLE))
            .addAction(button(android.R.drawable.ic_media_previous,"prev"))
            .addAction(playing?button(android.R.drawable.ic_media_pause,"pause"):button(android.R.drawable.ic_media_play,"play"))
            .addAction(button(android.R.drawable.ic_media_next,"next"))
            .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0,1,2))
            .build();
        if(playing){
            if(!foreground){startForeground(41,note);foreground=true;}
            else getSystemService(NotificationManager.class).notify(41,note);
        }else{
            if(foreground)stopForeground(STOP_FOREGROUND_DETACH);
            foreground=false;
            getSystemService(NotificationManager.class).notify(41,note);
        }
    }
    private void clearPlayer(){
        ready=false;
        if(player!=null){player.release();player=null;}
    }
    private boolean requestFocus(){
        if(manager.getMode()==AudioManager.MODE_IN_CALL||manager.getMode()==AudioManager.MODE_RINGTONE||
            manager.requestAudioFocus(focus)!=AudioManager.AUDIOFOCUS_REQUEST_GRANTED){pause();return false;}
        return true;
    }
    private void start(boolean fallback){
        if(library!=Library.active||index<0||index>=queue.size()){stopSelf();return;}
        clearPlayer();
        String id=queue.get(index);
        track=library.tracks.get(id);
        if(track==null){stopSelf();return;}
        playing=true;failed=false;
        updateArt(track);
        publish();
        if(!requestFocus())return;
        try{
            player=new MediaPlayer();
            player.setAudioAttributes(attributes);
            library.output.apply(player);
            player.setWakeMode(this,PowerManager.PARTIAL_WAKE_LOCK);
            player.setOnPreparedListener(p->{
                if(p!=player)return;
                ready=true;
                if(playing){p.start();library.played(track);}
                publish();
            });
            player.setOnCompletionListener(p->{
                if(p!=player)return;
                if(index+1<queue.size())skip(1);
                else {pause();seek(0);}
            });
            player.setOnSeekCompleteListener(p->{if(p==player)publish();});
            player.setOnErrorListener((p,what,extra)->{
                if(p==player)error(fallback);
                return true;
            });
            player.setDataSource(library.stream(id,fallback));
            player.prepareAsync();
        }catch(Exception e){error(fallback);}
    }
    private void error(boolean fallback){
        clearPlayer();
        if(!fallback&&playing&&!library.offline){start(true);return;}
        failed=true;pause();
    }
    JSONArray queueIds(){return new JSONArray(queue);}
    void playAt(int version,int at){
        if(version!=queueVersion||at<0||at>=queue.size())return;
        index=at;
        start(false);
    }
    void skip(int delta){
        if(queue.isEmpty())return;
        if(delta<0&&playing){
            // A track that is still preparing already starts at zero.
            seek(0);
            return;
        }
        index=(index+delta+queue.size())%queue.size();
        start(false);
    }
    void pause(){
        if(ready&&player.isPlaying())player.pause();
        playing=false;
        manager.abandonAudioFocusRequest(focus);
        publish();
    }
    void resume(){
        if(track==null||playing)return;
        if(player==null){start(false);return;}
        playing=true;publish();
        if(!requestFocus())return;
        if(ready){player.start();library.played(track);}
        publish();
    }
    void seek(long ms){if(ready)player.seekTo(Math.max(0,ms),MediaPlayer.SEEK_CLOSEST);}
    JSONObject state()throws Exception{
        if(track==null)return new JSONObject();
        JSONObject state=new JSONObject().put("id",track.getString("remote")).put("playing",playing).put("error",failed)
            .put("position",position()).put("duration",duration()).put("ready",ready);
        state.put("queueIndex",index).put("queueVersion",queueVersion);
        library.output.describe(state,ready&&playing?player:null);
        return state;
    }
    @Override public void onDestroy(){
        instance=null;upcoming=null;
        manager.abandonAudioFocusRequest(focus);
        if(removeModeListener!=null)removeModeListener.run();
        unregisterReceiver(unplug);
        pictures.shutdownNow();
        handler.removeCallbacksAndMessages(null);
        clearPlayer();
        session.release();
        stopForeground(STOP_FOREGROUND_REMOVE);
        getSystemService(NotificationManager.class).cancel(41);
        super.onDestroy();
    }
}
