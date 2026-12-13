
package com.eden.game;
 
import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
 
public class MainActivity extends Activity {
  private WebView web;
  private boolean failed = false;
 
  @Override
  protected void onCreate(Bundle saved) {
    super.onCreate(saved);
    Window w = getWindow();
    w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON | WindowManager.LayoutParams.FLAG_FULLSCREEN);
    if (Build.VERSION.SDK_INT >= 28) {
      WindowManager.LayoutParams lp = w.getAttributes();
      lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
      w.setAttributes(lp);
    }
    web = new WebView(this);
    web.setBackgroundColor(Color.BLACK);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setDatabaseEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setCacheMode(WebSettings.LOAD_DEFAULT);
    // 화면 크기를 기기 그대로 쓰게 (확대돼서 잘리는 문제 방지)
    s.setLoadWithOverviewMode(false);
    s.setUseWideViewPort(false);
    s.setSupportZoom(false);
    s.setBuiltInZoomControls(false);
    s.setTextZoom(100);
    s.setUserAgentString(s.getUserAgentString() + " EdenApp/1.0");
    web.setWebChromeClient(new WebChromeClient());
    web.setWebViewClient(new WebViewClient() {
      @Override
      public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        Uri home = Uri.parse(BuildConfig.GAME_URL);
        if (u.getHost() != null && u.getHost().equals(home.getHost())) return false;
        try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { }
        return true;
      }
      @Override
      public void onPageFinished(WebView v, String url) { refit(); }
      @Override
      public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
        if (r.isForMainFrame() && !failed) { failed = true; showOffline(); }
      }
    });
    setContentView(web);
    hideBars();
    if (saved != null) web.restoreState(saved); else web.loadUrl(BuildConfig.GAME_URL);
  }
 
  private void showOffline() {
    String html = "<html><body style='margin:0;background:#0b0705;color:#f0dcb5;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;text-align:center'>"
      + "<div><h1 style='font-family:Georgia,serif;letter-spacing:.3em;color:#f6e3b0'>EDEN</h1>"
      + "<p>서버에 연결하지 못했어요.<br>인터넷 연결을 확인해 주세요.</p>"
      + "<button onclick=\"location.href='" + BuildConfig.GAME_URL + "'\" style='margin-top:12px;padding:12px 28px;font-size:16px;border:0;background:#f0a64a;color:#2a1405'>다시 시도</button></div></body></html>";
    web.loadDataWithBaseURL(BuildConfig.GAME_URL, html, "text/html", "utf-8", null);
    web.postDelayed(() -> failed = false, 1500);
  }
 
  @SuppressWarnings("deprecation")
  private void hideBars() {
    web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
      | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
      | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
  }
 
  private void refit() {
    // 상단바가 숨겨진 뒤 게임 화면 크기를 다시 맞춰요.
    web.postDelayed(() -> web.evaluateJavascript("dispatchEvent(new Event('resize'))", null), 300);
  }
 
  @Override public void onWindowFocusChanged(boolean f) { super.onWindowFocusChanged(f); if (f) { hideBars(); refit(); } }
  @Override protected void onPause() { super.onPause(); web.onPause(); }
  @Override protected void onResume() { super.onResume(); web.onResume(); hideBars(); }
  @Override protected void onSaveInstanceState(Bundle o) { super.onSaveInstanceState(o); web.saveState(o); }
 
  @Override
  @SuppressWarnings("deprecation")
  public void onBackPressed() {
    // 열린 창이 있으면 닫고, 없으면 앱을 뒤로 보내요(게임은 꺼지지 않음).
    web.evaluateJavascript("(function(){var p=document.querySelector('#pn.on,#md.on');if(p){var c=p.querySelector('[data-a=close],.btn.g');if(c){c.click();return 1}}return 0})()",
      r -> { if (!"1".equals(r)) moveTaskToBack(true); });
  }
}
