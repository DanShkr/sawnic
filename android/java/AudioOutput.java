package space.sawn.sawnic;

import android.app.*;
import android.content.*;
import android.media.*;
import android.os.Build;
import android.provider.Settings;
import android.widget.Toast;
import java.util.*;
import org.json.*;

final class AudioOutput {
    private AudioDeviceInfo preferred;

    private static String kind(AudioDeviceInfo d){
        if(d==null)return "output";
        switch(d.getType()){
            case AudioDeviceInfo.TYPE_BUILTIN_SPEAKER:return "phone";
            case AudioDeviceInfo.TYPE_WIRED_HEADSET:
            case AudioDeviceInfo.TYPE_WIRED_HEADPHONES:
            case AudioDeviceInfo.TYPE_USB_HEADSET:return "headphones";
            case AudioDeviceInfo.TYPE_BLUETOOTH_A2DP:
            case AudioDeviceInfo.TYPE_BLE_HEADSET:
            case AudioDeviceInfo.TYPE_BLE_SPEAKER:
            case AudioDeviceInfo.TYPE_HEARING_AID:return "bluetooth";
            case AudioDeviceInfo.TYPE_HDMI:
            case AudioDeviceInfo.TYPE_HDMI_ARC:
            case AudioDeviceInfo.TYPE_HDMI_EARC:
            case AudioDeviceInfo.TYPE_LINE_ANALOG:
            case AudioDeviceInfo.TYPE_LINE_DIGITAL:
            case AudioDeviceInfo.TYPE_USB_DEVICE:
            case AudioDeviceInfo.TYPE_USB_ACCESSORY:return "external";
            default:return "output";
        }
    }

    private static String name(AudioDeviceInfo d){
        String type=kind(d);
        if(!"bluetooth".equals(type)&&!"external".equals(type))return "";
        String product=String.valueOf(d.getProductName()).trim();
        return product.equals(Build.MODEL)? "":product;
    }

    void describe(JSONObject state,MediaPlayer player)throws JSONException{
        AudioDeviceInfo actual=null;
        if(Build.VERSION.SDK_INT>=28&&player!=null){
            try{actual=player.getRoutedDevice();}catch(IllegalStateException ignored){}
        }
        state.put("output",kind(actual)).put("deviceName",name(actual));
    }

    void apply(MediaPlayer player){
        if(preferred!=null&&!prefer(player,preferred))preferred=null;
    }

    boolean prefer(MediaPlayer player,AudioDeviceInfo device){
        if(Build.VERSION.SDK_INT<28||player==null)return false;
        try{return player.setPreferredDevice(device);}
        catch(IllegalStateException e){return false;}
    }

    void disconnected(MediaPlayer player){
        if(preferred!=null)prefer(player,null);
        preferred=null;
    }

    private void bluetooth(Activity activity,JSONObject labels){
        try{activity.startActivity(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS));}
        catch(ActivityNotFoundException e){Toast.makeText(activity,labels.optString("failed"),Toast.LENGTH_SHORT).show();}
    }

    void choose(Activity activity,Library library,JSONObject labels){
        if(Build.VERSION.SDK_INT<28){
            bluetooth(activity,labels);
            return;
        }
        if(Build.VERSION.SDK_INT>=34){
            try{
                if(MediaRouter2.getInstance(activity).showSystemOutputSwitcher())return;
            }catch(RuntimeException ignored){ /* Some Android builds omit the system picker. */ }
        }
        List<AudioDeviceInfo> devices=new ArrayList<>();
        List<String> names=new ArrayList<>();
        names.add(labels.optString("automatic"));
        devices.add(null);
        int selected=0;
        AudioManager manager=activity.getSystemService(AudioManager.class);
        for(AudioDeviceInfo d:manager.getDevices(AudioManager.GET_DEVICES_OUTPUTS)){
            if("output".equals(kind(d)))continue;
            if(preferred!=null&&preferred.getId()==d.getId())selected=devices.size();
            devices.add(d);
            String n=name(d);
            names.add(n.isEmpty()?labels.optString(kind(d)):n);
        }
        new AlertDialog.Builder(activity)
            .setTitle(labels.optString("output"))
            .setSingleChoiceItems(names.toArray(new String[0]),selected,(dialog,i)->{
                dialog.dismiss();
                Playback service=Playback.instance;
                if(library!=Library.active||(service!=null&&!service.prefer(devices.get(i)))){
                    Toast.makeText(activity,labels.optString("failed"),Toast.LENGTH_SHORT).show();
                    return;
                }
                preferred=devices.get(i);
            })
            .setNeutralButton("Bluetooth",(dialog,i)->bluetooth(activity,labels))
            .setNegativeButton(android.R.string.cancel,null).show();
    }
}
