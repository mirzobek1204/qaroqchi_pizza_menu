package com.qaroqchipizza.app;

import android.app.*;
import android.content.*;
import android.content.pm.*;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import org.json.*;
import java.io.*;
import java.net.*;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.*;

public final class Main extends Activity {
 static final String SITE="https://qaroqchi-pizza-x9de.onrender.com";
 static final String COARSE="android.permission.ACCESS_COARSE_LOCATION",FINE="android.permission.ACCESS_FINE_LOCATION";
 WebView web;
 GeolocationPermissions.Callback geo;
 String origin;
 ExecutorService io=Executors.newSingleThreadExecutor();
 long lastCheck;
 boolean resumed, installing, prompted, offline;
 JSONObject pending;
 final Handler ui=new Handler(Looper.getMainLooper());
 final Map<Integer,String> statuses=new HashMap<>();
 final Runnable checkOrders=new Runnable(){
  public void run(){
   if(!resumed)return;
   if(!offline)web.evaluateJavascript("typeof orders==='undefined'?[]:orders.slice(0,12).map(o=>[o.id,o.status])",data->{
    try{
     JSONArray rows=new JSONArray(data);
     for(int i=0;i<rows.length();i++){
      JSONArray item=rows.getJSONArray(i);
      int id=item.getInt(0);String next=item.getString(1),old=statuses.put(id,next);
      if(old!=null&&!old.equals(next))notifyOrder(id,next);
     }
    }catch(Exception ignored){}
   });
   ui.postDelayed(this,4000);
  }
 };
 void notifyOrder(int id,String state){
  if(Build.VERSION.SDK_INT>=33&&checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=0)return;
  String label;
  switch(state){
   case "accepted": label="Buyurtma qabul qilindi";break;
   case "preparing": label="Tayyorlanmoqda";break;
   case "delivering":label="Yetkazib berilmoqda";break;
   case "done":label="Buyurtma yakunlandi";break;
   case "cancelled":label="Buyurtma bekor qilindi";break;
   default:return;
  }
  NotificationManager n=getSystemService(NotificationManager.class);
  Notification.Builder b=new Notification.Builder(this);
  if(Build.VERSION.SDK_INT>=26){
   n.createNotificationChannel(new NotificationChannel("orders","Buyurtmalar",3));
   b.setChannelId("orders");
  }
  PendingIntent open=PendingIntent.getActivity(this,id,new Intent(this,Main.class).putExtra("order",id),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
  n.notify(id,b.setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle("Qaroqchi Pizza").setContentText(label).setContentIntent(open).setAutoCancel(true).build());
 }
 void openOrder(Intent intent){
  int id=intent.getIntExtra("order",0);
  if(id>0){intent.removeExtra("order");web.evaluateJavascript("if(typeof track==='function')refresh('orders').then(()=>track("+id+"))",null);}
 }
 protected void onNewIntent(Intent i){super.onNewIntent(i);openOrder(i);}
 protected void onCreate(Bundle state){
  super.onCreate(state);
  web=new WebView(this);setContentView(web);
  if(Build.VERSION.SDK_INT>=35)web.setOnApplyWindowInsetsListener((v,in)->{
    android.graphics.Insets s=in.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
    v.setPadding(s.left,s.top,s.right,s.bottom);return WindowInsets.CONSUMED;
  });
  WebSettings w=web.getSettings();
  w.setUserAgentString(w.getUserAgentString()+" QaroqchiPizza/1.0.1");
  w.setJavaScriptEnabled(true);w.setDomStorageEnabled(true);w.setGeolocationEnabled(true);
  w.setAllowFileAccess(false);w.setAllowContentAccess(false);w.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
  android.webkit.CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
  web.setWebChromeClient(new WebChromeClient(){
   public void onGeolocationPermissionsShowPrompt(String o,GeolocationPermissions.Callback c){
    if(!SITE.equals(o)&&!(SITE+"/").equals(o)){c.invoke(o,false,false);return;}
    if(checkSelfPermission(COARSE)==0){c.invoke(o,true,false);return;}
    geo=c;origin=o;requestPermissions(new String[]{FINE,COARSE},1);
   }
  });
  web.setWebViewClient(new WebViewClient(){
   public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest request){
    return Storefront.read(getAssets(),request);
   }
   public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){
    if(!req.isForMainFrame())return false;
    Uri url=req.getUrl();String scheme=url.getScheme();
    if(SITE.equals(scheme+"://"+url.getAuthority()))return !"/".equals(url.getPath());
    if("https".equals(scheme)||"tel".equals(scheme))try{startActivity(new Intent(Intent.ACTION_VIEW,url));}catch(Exception ignored){}
    return true;
   }
   public void onReceivedError(WebView v,WebResourceRequest req,WebResourceError e){if(req.isForMainFrame())retry();}
   public void onReceivedHttpError(WebView v,WebResourceRequest req,WebResourceResponse e){if(req.isForMainFrame())retry();}
   public void onPageFinished(WebView v,String url){if(!offline&&url.startsWith(SITE+"/"))openOrder(getIntent());}
  });
  web.loadUrl(SITE+"/");
  if(Build.VERSION.SDK_INT>=33&&!getPreferences(0).getBoolean("asked",false)){
   getPreferences(0).edit().putBoolean("asked",true).apply();
   requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},2);
  }
 }
 void retry(){
  if(offline||isFinishing())return;
  offline=true;
  new AlertDialog.Builder(this).setTitle("Saytga ulanib bo‘lmadi").setMessage("Internet aloqasini tekshiring.").setCancelable(false)
   .setPositiveButton("Qayta urinish",(d,i)->{offline=false;web.loadUrl(SITE+"/");}).setNegativeButton("Chiqish",(d,i)->finish()).show();
 }
 public void onRequestPermissionsResult(int request,String[] names,int[] results){
  super.onRequestPermissionsResult(request,names,results);
  if(request==1&&geo!=null){geo.invoke(origin,checkSelfPermission(COARSE)==0,false);geo=null;}
 }
 public void onBackPressed(){
  web.evaluateJavascript("(()=>{const d=document.querySelector('dialog[open]');if(!d)return false;if(d.classList.contains('expanded'))d.querySelector('[data-act=expand-map]').click();else if(d.querySelector('[data-act=location-back]'))d.querySelector('[data-act=location-back]').click();else d.close();return true})()",result->{
   if(!"true".equals(result)){if(web.canGoBack())web.goBack();else finish();}
  });
 }
 protected void onResume(){
  super.onResume();resumed=true;ui.post(checkOrders);
  if(!installing&&System.currentTimeMillis()-lastCheck>300000){lastCheck=System.currentTimeMillis();ui.postDelayed(()->{if(resumed&&!isDestroyed())io.execute(this::checkUpdate);else lastCheck=0;},3000);}
 }
 protected void onPause(){resumed=false;ui.removeCallbacks(checkOrders);android.webkit.CookieManager.getInstance().flush();super.onPause();}
 protected void onDestroy(){io.shutdownNow();web.destroy();super.onDestroy();}
 static HttpURLConnection connect(String url)throws Exception{
  HttpURLConnection c=(HttpURLConnection)new URL(url).openConnection();
  c.setConnectTimeout(15000);c.setReadTimeout(60000);c.setInstanceFollowRedirects(false);return c;
 }
 void checkUpdate(){
  try{
   HttpURLConnection c=connect(SITE+"/api/app/update");
   StringBuilder data=new StringBuilder();
   try(BufferedReader in=new BufferedReader(new InputStreamReader(c.getInputStream(),"UTF-8"))){
    String line;while((line=in.readLine())!=null){data.append(line);if(data.length()>1000000)return;}
   }
   JSONObject json=new JSONObject(data.toString());
   int build=getPackageManager().getPackageInfo(getPackageName(),0).versionCode;
   ui.post(()->{if(!resumed||isDestroyed()){lastCheck=0;return;}
    JSONObject r=json.optJSONObject("release");
    if(r!=null&&r.optInt("code")>build){if(!prompted)offer(r);return;}
    JSONArray news=json.optJSONArray("news");
    if(news!=null)for(int j=0;j<news.length();j++){
     JSONObject item=news.optJSONObject(j);if(item==null)continue;
     String key="read."+item.optInt("id");
     if(!getPreferences(0).getBoolean(key,false)){
      new AlertDialog.Builder(this).setTitle(item.optString("title")).setMessage(item.optString("text")).setPositiveButton("Tushunarli",(d,i)->getPreferences(0).edit().putBoolean(key,true).apply()).show();break;
     }
    }
   });
   HttpURLConnection stats=connect(SITE+"/api/app/version");stats.setDoOutput(true);stats.setRequestProperty("Content-Type","application/json");
   try(OutputStream o=stats.getOutputStream()){o.write(("{\"code\":"+build+"}").getBytes("UTF-8"));}
   stats.getResponseCode();stats.disconnect();
  }catch(Exception ignored){lastCheck=0;}
 }
 void offer(JSONObject r){
  prompted=true;
  AlertDialog.Builder box=new AlertDialog.Builder(this).setTitle("Yangi versiya mavjud!").setMessage(r.optString("title")+" · "+r.optLong("size")/1024+" KB\n"+r.optString("text")).setPositiveButton("Yangilash",(d,i)->download(r));
  if(!r.optBoolean("mandatory"))box.setNegativeButton("Keyinroq",null);
  else box.setCancelable(false).setNegativeButton("Chiqish",(d,i)->finish());
  box.show();
 }
 void download(JSONObject r){
  if(installing)return;
  installing=true;
  ProgressDialog bar=new ProgressDialog(this);bar.setProgressStyle(ProgressDialog.STYLE_HORIZONTAL);bar.setTitle("Yangilanish yuklanmoqda");bar.setCancelable(false);bar.show();
  io.execute(()->{
   try{
    String link=r.getString("url");
    if(!link.matches("https://github[.]com/mirzobek1204/(Qaroqchi-Pizza-Releases|qaroqchi_pizza_menu)/releases/download/v[0-9.]+/Qaroqchi-Pizza-v[0-9.]+[.]apk"))throw new IOException();
    int size=r.getInt("size");if(size<1||size>300000000)throw new IOException();
    HttpURLConnection c=connect(link);
    if(c.getResponseCode()==302){
     URL dest=new URL(c.getHeaderField("Location"));c.disconnect();
     if(!"https".equals(dest.getProtocol())||!dest.getHost().equals("release-assets.githubusercontent.com"))throw new IOException();
     c=connect(dest.toString());
    }
    if(c.getResponseCode()!=200)throw new IOException();
    File tmp=new File(getFilesDir(),"pending.apk");
    MessageDigest hash=MessageDigest.getInstance("SHA-256");
    int total=0;
    try(InputStream in=c.getInputStream();FileOutputStream out=new FileOutputStream(tmp)){
     byte[] buf=new byte[32768];int n;
     while((n=in.read(buf))!=-1){total+=n;if(total>size)throw new IOException();hash.update(buf,0,n);out.write(buf,0,n);int progress=(int)(total*100L/size);ui.post(()->bar.setProgress(progress));}
    }
    StringBuilder digest=new StringBuilder();for(byte b:hash.digest())digest.append(String.format(Locale.ROOT,"%02x",b&255));
    if(total!=size||!digest.toString().equals(r.getString("sha256")))throw new IOException();
    PackageManager pm=getPackageManager();
    PackageInfo apk=pm.getPackageArchiveInfo(tmp.getPath(),PackageManager.GET_SIGNATURES);
    PackageInfo current=pm.getPackageInfo(getPackageName(),PackageManager.GET_SIGNATURES);
    if(apk==null||!getPackageName().equals(apk.packageName)||apk.versionCode!=r.getInt("code")||apk.versionCode<=current.versionCode||current.signatures==null||current.signatures.length==0||!Arrays.equals(apk.signatures,current.signatures))throw new IOException();
    if(!tmp.renameTo(new File(getFilesDir(),"update.apk")))throw new IOException();
    ui.post(()->{if(isDestroyed())return;bar.dismiss();pending=r;install();});
   }catch(Exception e){ui.post(()->{if(isDestroyed())return;bar.dismiss();installing=false;Toast.makeText(this,"Yuklab bo‘lmadi. Qayta urinib ko‘ring.",Toast.LENGTH_LONG).show();offer(r);});}
  });
 }
 void install(){
  try{
   if(Build.VERSION.SDK_INT>=26&&!getPackageManager().canRequestPackageInstalls()){
    startActivityForResult(new Intent("android.settings.MANAGE_UNKNOWN_APP_SOURCES",Uri.parse("package:"+getPackageName())),7);return;
   }
   startActivityForResult(new Intent(Intent.ACTION_VIEW).setDataAndType(ApkProvider.URI,"application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION).putExtra(Intent.EXTRA_RETURN_RESULT,true),8);
  }catch(Exception e){installing=false;offer(pending);}
 }
 protected void onActivityResult(int request,int result,Intent data){
  super.onActivityResult(request,result,data);
  if(pending==null)return;
  if(request==7&&Build.VERSION.SDK_INT>=26&&getPackageManager().canRequestPackageInstalls()){install();return;}
  installing=false;if(result!=RESULT_OK)offer(pending);
 }
}
