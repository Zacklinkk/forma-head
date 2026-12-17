// Stream a triangulated OBJ. No material paths or group names used.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
int main(int argc,char **argv){
 if(argc!=4)return 1;
 FILE *verts=fopen(argv[1],"wb"),*uv=fopen(argv[2],"wb"),*faces=fopen(argv[3],"wb");
 if(!verts||!uv||!faces)return 2;
 char line[1024];
 while(fgets(line,sizeof(line),stdin)){
   if(line[0]=='v'&&(line[1]==' '||line[1]=='t')){
      float a[3];int isUV=line[1]=='t';char *p=line+2+isUV;
      for(int j=0;j<3-isUV;j++){
        char *s=p;a[j]=strtof(s,&p);if(p==s)return 3;
      }
      if(fwrite(a,sizeof(float),3-isUV,isUV?uv:verts)!=(size_t)(3-isUV))return 4;
   }else if(line[0]=='f'&&line[1]==' '){
      char *p=line+2;int32_t a[6];
      for(int j=0;j<3;j++){
        char *s=p;a[2*j]=strtol(s,&p,10)-1;
        if(p==s||*p!='/')return 5;
        s=p+1;a[2*j+1]=strtol(s,&p,10)-1;
        if(p==s||a[2*j]<0||a[2*j+1]<0)return 6;
        if(*p=='/')strtol(p+1,&p,10);
      }
      if(fwrite(a,sizeof(int32_t),6,faces)!=6)return 7;
   }
 }
 return fclose(verts)||fclose(uv)||fclose(faces);
}
