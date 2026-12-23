
#define attribute in
#define varying out
#define texture2D texture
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
	
#define HAS_NORMAL
#define DOUBLE_SIDED
uniform mat4 modelMatrix;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;
uniform mat3 normalMatrix;
uniform vec3 cameraPosition;
uniform bool isOrthographic;
#ifdef USE_INSTANCING
	attribute mat4 instanceMatrix;
#endif
#ifdef USE_INSTANCING_COLOR
	attribute vec3 instanceColor;
#endif
#ifdef USE_INSTANCING_MORPH
	uniform sampler2D morphTexture;
#endif
attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;
#ifdef USE_UV1
	attribute vec2 uv1;
#endif
#ifdef USE_UV2
	attribute vec2 uv2;
#endif
#ifdef USE_UV3
	attribute vec2 uv3;
#endif
#ifdef USE_TANGENT
	attribute vec4 tangent;
#endif
#if defined( USE_COLOR_ALPHA )
	attribute vec4 color;
#elif defined( USE_COLOR )
	attribute vec3 color;
#endif
#ifdef USE_SKINNING
	attribute vec4 skinIndex;
	attribute vec4 skinWeight;
#endif

attribute vec3 spine;attribute vec4 pivot;uniform float birth,stemProgress,budScale;varying vec3 gaze,N;varying vec2 tex;varying float height,front;void main(){vec3 p=position;float t=uv.y;front=0.;if(birth<3.84){if(uv.x>5.5){p=pivot.xyz+(position-pivot.xyz)*budScale;front=budScale*1.94-.22-t;}else if(uv.x>1.5&&uv.x<3.5){float a=stemProgress-t;float b=smoothstep(0.,.042,a+.052*smoothstep(2.88,3.13,birth));p=mix(spine,position,b);front=a;}else{float c=(birth-mix(1.95,2.23,pivot.w))/mix(1.07,1.19,pivot.w);if(uv.x>3.5){float d=smoothstep(0.,.23,c);p=pivot.xyz+(position-pivot.xyz)*d;front=c/.23-t;}else{float d=smoothstep(.23,.92,c);float e=smoothstep(.26+.17*t,.76+.24*t,c);vec3 f=position-spine;p=pivot.xyz+d*(spine-pivot.xyz+f*(.14+.86*e));p.y+=1.04*d*(1.-d)*t*t+1.08*d*(1.-e)*length(f);front=(c-.25)*1.78-t;}}}vec4 mv=modelViewMatrix*vec4(p,1.);gaze= -mv.xyz;N=normalMatrix*normal;tex=uv;height=p.y-(-2.48);gl_Position=projectionMatrix*mv;}