package com.qaroqchipizza.app;

import android.content.res.AssetManager;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import java.io.IOException;
import java.util.HashMap;
import java.util.Map;

/** Only immutable customer resources. API calls keep the production origin and cookies. */
final class Storefront {
    static WebResourceResponse read(AssetManager assets, WebResourceRequest request) {
        Uri uri = request.getUrl();
        if (!"GET".equals(request.getMethod()) ||
            !Main.SITE.equals(uri.getScheme() + "://" + uri.getAuthority())) return null;
        String path = uri.getPath();
        if ("/".equals(path)) path = "/index.html";
        if (path == null || path.contains("..") || !path.matches("/[a-zA-Z0-9._/-]+") ||
            path.startsWith("/api/") || path.startsWith("/uploads/")) return null;
        String mime;
        if (path.endsWith(".js")) mime = "text/javascript";
        else if (path.endsWith(".css")) mime = "text/css";
        else if (path.endsWith(".webp")) mime = "image/webp";
        else if (path.endsWith(".woff2")) mime = "font/woff2";
        else if (path.endsWith(".svg")) mime = "image/svg+xml";
        else if (path.equals("/index.html")) mime = "text/html";
        else return null;
        Map<String,String> headers = new HashMap<>();
        headers.put("X-Content-Type-Options","nosniff");
        headers.put("Content-Security-Policy","default-src 'self'; object-src 'none'; base-uri 'none'; " +
            "script-src 'self' https://unpkg.com https://maps.googleapis.com https://maps.gstatic.com https://api-maps.yandex.ru https://yastatic.net; " +
            "connect-src 'self' https://*.googleapis.com https://*.gstatic.com https://*.google.com https://tiles.openfreemap.org https://unpkg.com https://*.yandex.ru https://*.yandex.net https://*.yandex.com; " +
            "img-src 'self' https: blob: data:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline' https:; font-src 'self' https: data:");
        try {
            return new WebResourceResponse(mime,mime.startsWith("text/")?"UTF-8":null,
                200,"OK",headers,assets.open("shop"+path));
        } catch (IOException absent) { return null; }
    }
}
