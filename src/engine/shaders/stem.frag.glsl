#define varying in
layout(location = 0) out highp vec4 pc_fragColor;
#define gl_FragColor pc_fragColor
#define gl_FragDepthEXT gl_FragDepth
#define texture2D texture
#define textureCube texture
#define texture2DProj textureProj
#define texture2DLodEXT textureLod
#define texture2DProjLodEXT textureProjLod
#define textureCubeLodEXT textureLod
#define texture2DGradEXT textureGrad
#define texture2DProjGradEXT textureProjGrad
#define textureCubeGradEXT textureGrad
precision highp float;
	precision highp int;
	precision highp sampler2D;
	precision highp samplerCube;
	precision highp sampler3D;
	precision highp sampler2DArray;
	precision highp sampler2DShadow;
	precision highp samplerCubeShadow;
	precision highp sampler2DArrayShadow;
	precision highp isampler2D;
	precision highp isampler3D;
	precision highp isamplerCube;
	precision highp isampler2DArray;
	precision highp usampler2D;
	precision highp usampler3D;
	precision highp usamplerCube;
	precision highp usampler2DArray;
	
#define DOUBLE_SIDED
uniform mat4 viewMatrix;
uniform vec3 cameraPosition;
uniform bool isOrthographic;
#define OPAQUE
vec4 LinearTransferOETF( in vec4 value ) {
	return value;
}
vec4 sRGBTransferEOTF( in vec4 value ) {
	return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );
}
vec4 sRGBTransferOETF( in vec4 value ) {
	return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );
}
vec4 linearToOutputTexel( vec4 value ) {
	return LinearTransferOETF( vec4( mat3( 1.0000,0.0000,-0.0000,-0.0000,1.0000,-0.0000,-0.0000,0.0000,1.0000 ) * value.rgb, value.a ) );
}
float luminance( const in vec3 rgb ) {
	const vec3 weights = vec3( 0.2126, 0.7152, 0.0722 );
	return dot( weights, rgb );
}


uniform vec3 uR_0,uR_1,uR_2,uR_3,uR_4;uniform float uRampOn,uRampExp,uRampGamma;
float lum3(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
vec3 rampMap(vec3 base){
  float k=pow(clamp(lum3(base)*uRampExp,0.,1.),uRampGamma);
  vec3 r=mix(uR_0,uR_1,smoothstep(0.,.30,k));
  r=mix(r,uR_2,smoothstep(.24,.58,k));
  r=mix(r,uR_3,smoothstep(.58,.88,k));
  r=mix(r,uR_4,smoothstep(.86,1.,k));
  vec3 chroma=base-vec3(lum3(base));
  return max(r+chroma*.22,vec3(0.));
}
varying vec3 gaze,N;varying vec2 tex;varying float height,front;uniform float light,time,peak,charge,grade,birth,dissolve;uniform vec3 lamp,warmLamp,petalTint,refractionTint,edgeTint;uniform vec2 resolution;uniform sampler2D backplate,mineral;uniform bool capture;uniform float uNoRefract;float a(float d,float thickness){float aa=max(.0001,.75*fwidth(d));return 1.-smoothstep(0.,aa+thickness,abs(d));}float e(vec2 q){vec2 f=floor(q);float h=fract(sin(dot(f,vec2(21.37,57.84)))*157.61);vec2 i=fract(q)-.25-.5*fract(h*vec2(7.,39.));float j=pow(.5+.5*sin(31.*h+1.5*time),4.);return smoothstep(.73,.99,h)*exp(-50.*dot(i,i))*(.31+j);}void main(){vec3 k=vec3(1.,.72,.52)+.65*(edgeTint-vec3(255.,210.,150.)/255.);vec3 l=vec3(.52,.84,1.)+.53*(refractionTint-vec3(87.,206.,255.)/255.);vec3 m=petalTint-vec3(40.,91.,218.)/255.;vec3 v=normalize(gaze);vec3 o=normalize(cross(dFdx(-gaze),dFdy(-gaze)));vec3 p=faceforward(normalize(N),-v,normalize(N));bool w=tex.x>5.5;bool A=tex.x<1.5||w;bool B= !A&&tex.x<3.5;if(B&&front<0.)discard;float C=0.;if(dissolve>0.){vec2 f=floor(tex*vec2(46.,B?155.:69.));float D=fract(sin(dot(f,vec2(31.71,57.21)))*1652.4);float E=.20+.46*clamp(1.-height/3.48,0.,1.)+.06*D;C=smoothstep(E-.016,E+.046,dissolve);if(C>.995||(capture&&C>.55))discard;}if(capture&& !w&&A)discard;vec3 n=normalize(mix(o,p,A?.91:.18));vec3 r=reflect(-v,n);float F=pow(max(dot(r,lamp),0.),36.);float G=pow(1.-clamp(dot(n,v),0.,1.),2.);float H=exp(-46.*pow(abs(.66*r.x-.41*r.y+.5*r.z-.37),2.));float I=exp(-52.*pow(abs(.56*r.y+.58*r.z+.22),2.));float t=tex.y;vec3 c=vec3(.04,.067,.16)+vec3(.11,.17,.23)*(.5+.5*r.y);if(A){float u=(tex.x-(w?6.:0.))*2.-1.,x=abs(u);float J=a(u,.022*(1.-t));float K=a(1.-x,.014);float L=7.4*(t-(.21*x+.047*x*x)*sin(2.8*t+.13))+.17*sin(8.*t)+.19*sign(u);float M=a(sin(3.14159*L),.052)*(1.-smoothstep(.19,.54,fwidth(L)));float O=a(sin(3.14159*(L*2.+1.67*x)),.048)*smoothstep(.26,.74,x);float P=(M+.31*O)*smoothstep(.04,.15,x)*(1.-smoothstep(.79,1.,x));float Q=pow(max(dot(r,warmLamp),0.),9.);float R=smoothstep(.04,.86,.52+.42*r.x+.23*sin(9.*t+time*.42));vec3 S=mix(l,k,R);vec3 T=texture2D(mineral,vec2(.51+.28*u,.16+.66*t)+.026*r.xy).rgb;float U=dot(r,vec3(.74,.54,-.4))+.22*lamp.x-.17;float V=smoothstep(.32,.94,dot(n,warmLamp)+.4*G);c=vec3(.018,.067,.16)+vec3(.053,.21,.36)*(.49+.46*r.y+.32*I);c+=.72*c.b*m;c+=l*(.14*I+.16*G+.19*F+.14*P+.28*J+.18*a(U,.044));c+=S*(.36*K+.12*P+.15*J+.38*T.r+.17*T.g);c+=k*(.13*H+.32*Q+.25*K*R+.5*T.b);c+=k*V*(.53*K+.2*J+.17*smoothstep(.74,1.,t));c*=w?.79:1.;if(birth<3.84){float W=front-.18*x;c+=mix(l,edgeTint,.36)*exp(-48.*W*W)*(.11+.52*J+.37*P+.2*K);}}else{c+=.55*c.b*m;float s=tex.x-(B?2.:4.);float X=a(sin(3.14159*s*(B?10.:7.)),.034);float Y=sin(31.416*s+6.*t+r.y*4.);c+=l*(.11+.24*I+.24*G+.14*X+.08*Y);c+=k*(.32*H+.49*F+.25*X*H);c+=k*e(vec2(s,t)*(B?vec2(11.,34.):vec2(5.,10.)));c+=vec3(.45,.29,.19)*exp(-abs(height)*7.4);if(birth<3.12){float d=front*(B?24.:4.);float Z=exp(-d*d)*(1.-smoothstep(2.81,3.12,birth));c+=mix(refractionTint,edgeTint,.27)*Z*(.38+.32*G+.18*X);}}if(!capture&&uNoRefract<.5){vec2 a0=n.xy*(A?.017:.022)*vec2(resolution.y/resolution.x,1.);vec3 b0=texture2D(backplate,gl_FragCoord.xy/resolution+a0).rgb;c+=b0*(A?.24:.21)*(.64+G);if(height<.25){vec3 c0=texture2D(backplate,gl_FragCoord.xy/resolution).rgb;c=mix(c,c0+vec3(.11,.06,.018),grade*(1.-smoothstep(.015,.23,height)));}}if(birth<1.94&&B){float d0=1.-smoothstep(1.52,1.94,birth);c*=1.-d0*vec3(.4,.32,.21);}c*=light*(1.+.19*peak+.11*charge);if(C>0.){c+=mix(refractionTint,edgeTint,.5)*sin(3.14159*C)*.47;if(!capture&&uNoRefract<.5)c=mix(c,texture2D(backplate,gl_FragCoord.xy/resolution).rgb,C);}if(uRampOn>.5){c=rampMap(c)*.78;}gl_FragColor=vec4(c,1.);}