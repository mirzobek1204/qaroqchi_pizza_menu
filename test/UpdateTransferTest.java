package com.qaroqchipizza.app;
import java.io.*;
import java.nio.file.*;
import java.util.*;
public final class UpdateTransferTest {
 static class Monitor implements UpdateTransfer.Observer {
  int percent=-1;
  boolean cancel;
  public boolean stopped(){return cancel && percent>=0;}
  public void progress(int value){
   if(value<=percent || value>100)throw new AssertionError();
   percent=value;
  }
 }
 static void check(byte[] body,int size,String digest,boolean cancel,boolean valid) throws Exception {
  Monitor monitor=new Monitor();
  monitor.cancel=cancel;
  ByteArrayOutputStream copy=new ByteArrayOutputStream();
  try{
   UpdateTransfer.copy(new ByteArrayInputStream(body),copy,size,digest,monitor);
   if(!valid||!Arrays.equals(copy.toByteArray(),body)||monitor.percent!=100)throw new AssertionError();
  }catch(IOException failure){
   if(valid||cancel!=(failure instanceof InterruptedIOException))throw failure;
  }
 }
 public static void main(String[] args)throws Exception{
  if(UpdateTransfer.available(3,2,true)||UpdateTransfer.available(3,3,true)||UpdateTransfer.available(3,4,false)||!UpdateTransfer.available(3,4,true))throw new AssertionError();
  byte[] bytes=Files.readAllBytes(Paths.get(args[0]));
  check(bytes,bytes.length,args[1],true,false);
  check(bytes,bytes.length,args[1],false,true);
  check(bytes,bytes.length+1,args[1],false,false);
  check(bytes,bytes.length-1,args[1],false,false);
  bytes[0]^=1;
  check(bytes,bytes.length,args[1],false,false);
  System.out.println("PASS 4 version cases and 5 transfers (cancel, retry, short, oversize, corrupt)");
 }
}
