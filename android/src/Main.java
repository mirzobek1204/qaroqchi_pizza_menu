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
 volatile boolean cancelled;
 volatile HttpURLConnection transfer;
 void stopDownload(){
  cancelled=true;
  HttpURLConnection current=transfer;
  if(current!=null)new Thread(current::disconnect).start();
 }
 final Handler ui=new Handler(Looper.getMainLooper());
 final Map<Integer,String> statuses=new HashMap<>();
 final Runnable checkOrders=new Runnable(){
  public void run(){
   if(!resumed)return;
   if(!offline)web.evaluateJavascript("window.qpNotifications ? window.qpNotifications() : null",data->{
    if(!resumed||isDestroyed())return;
    try{
     JSONObject state=new JSONObject(data);
     boolean promos=state.optBoolean("promos");
     if(getPreferences(0).getBoolean("promos",false)!=promos)
       getPreferences(0).edit().putBoolean("promos",promos).apply();
     JSONArray rows=state.getJSONArray("orders");
     for(int i=0;i<rows.length();i++){
      JSONArray item=rows.getJSONArray(i);
      int id=item.getInt(0);String next=item.getString(1),old=statuses.put(id,next);
      if(old!=null&&!old.equals(next))notifyOrder(id,next);
      if(item.optBoolean(2)&&!getPreferences(0).getBoolean("late."+id,false)){
       getPreferences(0).edit().putBoolean("late."+id,true).apply();
       notifyOrder(id,"delayed");
      }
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
   case "delayed":label="Buyurtmangiz kechikmoqda. Yangilangan vaqtni tekshiring.";break;
   case "ready":label="Buyurtmangiz tayyor";break;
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
  // Size the WebView itself to the safe area so fixed HTML controls and
  // the keyboard use the same viewport as ordinary page content.
  FrameLayout frame=new FrameLayout(this);
  frame.setBackgroundColor(0xfffffaf3);
  web=new WebView(this);
  frame.addView(web,new FrameLayout.LayoutParams(-1,-1));
  setContentView(frame);
  web.setBackgroundColor(0xfffffaf3);web.setOverScrollMode(View.OVER_SCROLL_IF_CONTENT_SCROLLS);
  if(Build.VERSION.SDK_INT>=30){
   getWindow().setStatusBarColor(android.graphics.Color.TRANSPARENT);
   getWindow().setNavigationBarColor(android.graphics.Color.TRANSPARENT);
   WindowInsetsController bars=getWindow().getInsetsController();
   if(bars!=null)bars.setSystemBarsAppearance(WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS|WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS,WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS|WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
  }
  if(Build.VERSION.SDK_INT>=30){getWindow().setDecorFitsSystemWindows(false);frame.setOnApplyWindowInsetsListener((v,in)->{
    android.graphics.Insets s=in.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
    v.setPadding(s.left,s.top,s.right,s.bottom);return WindowInsets.CONSUMED;
  });frame.requestApplyInsets();}
  WebSettings w=web.getSettings();
  w.setUserAgentString(w.getUserAgentString()+" QaroqchiPizza/2.0.3 (com.qaroqchipizza.app)");
  w.setJavaScriptEnabled(true);w.setDomStorageEnabled(true);w.setGeolocationEnabled(true);
  w.setAllowFileAccess(false);w.setAllowContentAccess(false);w.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
  android.webkit.CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
  web.setWebChromeClient(new WebChromeClient(){
   public void onGeolocationPermissionsShowPrompt(String o,GeolocationPermissions.Callback c){
    if(!SITE.equals(o)&&!(SITE+"/").equals(o)){c.invoke(o,false,false);return;}
    if(checkSelfPermission(FINE)==0||checkSelfPermission(COARSE)==0){c.invoke(o,true,false);return;}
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
    if(SITE.equals(scheme+"://"+url.getAuthority())){
     if("/app/check-update".equals(url.getPath())&&req.hasGesture()&&!installing){
      Toast.makeText(Main.this,"Yangilanish tekshirilmoqda…",Toast.LENGTH_SHORT).show();
      io.execute(()->checkUpdate(true));
     }
     return !"/".equals(url.getPath());
    }
    if("https".equals(scheme)||"tel".equals(scheme))try{startActivity(new Intent(Intent.ACTION_VIEW,url));}catch(Exception ignored){}
    return true;
   }
   public void onReceivedError(WebView v,WebResourceRequest req,WebResourceError e){if(req.isForMainFrame())retry();}
   public void onReceivedHttpError(WebView v,WebResourceRequest req,WebResourceResponse e){if(req.isForMainFrame())retry();}
   public void onPageFinished(WebView v,String url){
    if(SITE.equals(url)||(SITE+"/").equals(url)){if(offline)offline=false;openOrder(getIntent());}
   }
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
  try{
   InputStream in=getAssets().open("shop/index.html");
   ByteArrayOutputStream out=new ByteArrayOutputStream();
   byte[] buffer=new byte[8192];int n;
   while((n=in.read(buffer))!=-1)out.write(buffer,0,n);
   in.close();
   web.loadDataWithBaseURL(SITE+"/offline/",out.toString("UTF-8"),"text/html","UTF-8",SITE+"/offline/");
  }catch(Exception ignored){}
  final Runnable reconnect = new Runnable(){ public void run(){
   if(!offline||isFinishing())return;
   web.loadUrl(SITE+"/");
   ui.postDelayed(this,15000);
  } }; ui.postDelayed(reconnect,15000);
  new AlertDialog.Builder(this).setTitle("Aloqa vaqtincha uzildi").setMessage("Menyu qurilmadan ochildi. Internet tiklangach qayta urinib ko‘ring.").setCancelable(false)
   .setPositiveButton("Qayta urinish",(d,i)->{offline=false;web.loadUrl(SITE+"/");}).setNegativeButton("Chiqish",(d,i)->finish()).show();
 } public void onRequestPermissionsResult(int request,String[] names,int[] results){
  super.onRequestPermissionsResult(request,names,results);
  if(request==1&&geo!=null){geo.invoke(origin,checkSelfPermission(COARSE)==0,false);geo=null;}
 }
 public void onBackPressed(){
  web.evaluateJavascript("(()=>{if(window.qpBack)return window.qpBack();return false})()",result->{
   if(!"true".equals(result)){if(web.canGoBack())web.goBack();else finish();}
  });
 }
 protected void onResume(){
  super.onResume();resumed=true;ui.post(checkOrders);
  if(!installing&&System.currentTimeMillis()-lastCheck>300000){lastCheck=System.currentTimeMillis();ui.postDelayed(()->{if(resumed&&!isDestroyed())io.execute(this::checkUpdate);else lastCheck=0;},3000);}
 }
 protected void onPause(){resumed=false;ui.removeCallbacks(checkOrders);android.webkit.CookieManager.getInstance().flush();super.onPause();}
 protected void onDestroy(){stopDownload();ui.removeCallbacksAndMessages(null);io.shutdownNow();web.destroy();super.onDestroy();}
 static HttpURLConnection connect(String url)throws Exception{
  HttpURLConnection c=(HttpURLConnection)new URL(url).openConnection();
  c.setConnectTimeout(15000);c.setReadTimeout(60000);c.setInstanceFollowRedirects(false);return c;
 }
 void checkUpdate(){checkUpdate(false);}
 void checkUpdate(boolean manual){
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
    if(r!=null&&UpdateTransfer.available(build,r.optInt("code"),r.optInt("active")==1)){if(manual||!prompted)offer(r);return;}
    if(manual){Toast.makeText(this,"Sizda so‘nggi faol versiya o‘rnatilgan",Toast.LENGTH_LONG).show();return;}
    JSONArray news=json.optJSONArray("news");
    if(news!=null&&getPreferences(0).getBoolean("promos",false))for(int j=0;j<news.length();j++){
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
  }catch(Exception ignored){lastCheck=0;if(manual)ui.post(()->Toast.makeText(this,"Yangilanishni tekshirib bo‘lmadi",Toast.LENGTH_LONG).show());}
 }
 void offer(JSONObject r){
  prompted=true;
  String installed;
  try{installed=getPackageManager().getPackageInfo(getPackageName(),0).versionName;}catch(Exception e){return;}
  String description="Joriy versiya  "+installed+"\nYangi versiya  "+r.optString("title")+"   ·   "+String.format(Locale.ROOT,"%.2f MB",r.optLong("size")/1048576.0)+"\n\n"+r.optString("text");
  AlertDialog.Builder box=new AlertDialog.Builder(this).setIcon(getApplicationInfo().icon).setTitle("Yangi versiya mavjud!").setMessage(description).setPositiveButton("Hozir yangilash",(d,i)->download(r));
  if(!r.optBoolean("mandatory"))box.setNegativeButton("Keyinroq",null);
  else box.setCancelable(false).setNegativeButton("Chiqish",(d,i)->finish());
  box.show();
 }
 void download(JSONObject r){
  if(installing)return;
  installing=true;cancelled=false;
  ProgressDialog bar=new ProgressDialog(this);bar.setProgressStyle(ProgressDialog.STYLE_HORIZONTAL);bar.setTitle("Yangilanish yuklanmoqda");bar.setCancelable(false);bar.setButton(DialogInterface.BUTTON_NEGATIVE,"Bekor qilish",(d,i)->stopDownload());bar.show();
  io.execute(()->{
   File tmp=new File(getFilesDir(),"pending.apk");
   try{
    String link=r.getString("url");
    if(!link.matches("https://github[.]com/mirzobek1204/(Qaroqchi-Pizza-Releases|qaroqchi_pizza_menu)/releases/download/v[0-9.]+/Qaroqchi-Pizza-v[0-9.]+[.]apk"))throw new IOException();
    int size=r.getInt("size");if(size<1||size>300000000)throw new IOException();
    HttpURLConnection c=transfer=connect(link);if(cancelled)throw new IOException();
    if(c.getResponseCode()==302){
     URL dest=new URL(c.getHeaderField("Location"));c.disconnect();
     if(!"https".equals(dest.getProtocol())||!dest.getHost().equals("release-assets.githubusercontent.com"))throw new IOException();
     c=transfer=connect(dest.toString());if(cancelled)throw new IOException();
    }
    if(c.getResponseCode()!=200)throw new IOException();

    try(InputStream in=c.getInputStream();FileOutputStream out=new FileOutputStream(tmp)){
     UpdateTransfer.copy(in,out,size,r.getString("sha256"),new UpdateTransfer.Observer(){
      public boolean stopped(){return cancelled;}
      public void progress(int percent){ui.post(()->bar.setProgress(percent));}
     });
    }
    PackageManager pm=getPackageManager();
    PackageInfo apk=pm.getPackageArchiveInfo(tmp.getPath(),PackageManager.GET_SIGNATURES);
    PackageInfo current=pm.getPackageInfo(getPackageName(),PackageManager.GET_SIGNATURES);
    if(cancelled||apk==null||!r.getString("title").equals(apk.versionName)||apk.applicationInfo==null||apk.applicationInfo.minSdkVersion>Build.VERSION.SDK_INT||!getPackageName().equals(apk.packageName)||apk.versionCode!=r.getInt("code")||apk.versionCode<=current.versionCode||current.signatures==null||current.signatures.length==0||!Arrays.equals(apk.signatures,current.signatures))throw new IOException();
    if(!tmp.renameTo(new File(getFilesDir(),"update.apk")))throw new IOException();
    ui.post(()->{if(isDestroyed())return;bar.dismiss();if(cancelled){installing=false;if(r.optBoolean("mandatory"))offer(r);return;}pending=r;install();});
   }catch(Exception e){
    ui.post(()->{if(isDestroyed())return;bar.dismiss();installing=false;
     if(cancelled&&!r.optBoolean("mandatory")){new AlertDialog.Builder(this).setTitle("Yuklash bekor qilindi").setPositiveButton("Qayta urinish",(d,i)->download(r)).setNegativeButton("Keyinroq",null).show();return;}
     new AlertDialog.Builder(this).setTitle("Yuklash yakunlanmadi").setMessage("Internet yoki APK faylini tekshiring.").setCancelable(false)
      .setPositiveButton("Qayta urinish",(d,i)->download(r))
      .setNegativeButton(r.optBoolean("mandatory")?"Chiqish":"Keyinroq",(d,i)->{if(r.optBoolean("mandatory"))finish();}).show();
    });
   }finally{if(transfer!=null)transfer.disconnect();transfer=null;tmp.delete();}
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
  if(pending==null||(request!=7&&request!=8))return;
  if(request==7&&Build.VERSION.SDK_INT>=26&&getPackageManager().canRequestPackageInstalls()){install();return;}
  installing=false;if(result!=RESULT_OK&&pending.optBoolean("mandatory"))offer(pending);pending=null;
 }
}
