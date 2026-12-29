package com.qaroqchipizza.app;

import java.io.*;
import java.security.MessageDigest;
import java.util.Locale;

/** Shared by the installation path and the offline JVM tests. */
final class UpdateTransfer {
 interface Observer {
  boolean stopped();
  void progress(int percent);
 }

 static boolean available(int current, int candidate, boolean active) {
  return active && candidate > current;
 }

 static void copy(InputStream in, OutputStream out, int size, String expected, Observer observer) throws Exception {
  if (size <= 0 || size > 300000000 || !expected.matches("[0-9a-f]{64}")) throw new IOException();
  MessageDigest sha = MessageDigest.getInstance("SHA-256");
  int bytes = 0, last = -1;
  byte[] buffer = new byte[32768];
  while (true) {
   if (observer.stopped()) throw new InterruptedIOException();
   int n = in.read(buffer);
   if (n == -1) break;
   bytes += n;
   if (bytes > size) throw new IOException("Unexpected APK length");
   sha.update(buffer, 0, n);
   out.write(buffer, 0, n);
   int percent = (int)(bytes * 100L / size);
   if (percent != last) {
    last = percent;
    observer.progress(percent);
   }
  }
  StringBuilder digest = new StringBuilder();
  for (byte b : sha.digest()) digest.append(String.format(Locale.ROOT, "%02x", b & 255));
  if (bytes != size || !digest.toString().equals(expected)) throw new IOException("APK integrity check failed");
 }
}
