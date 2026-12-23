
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

uniform float time,open;uniform vec4 breath;attribute vec3 bud,budN;uniform vec3 warmLamp;
#ifdef SPARK
attribute vec2 blade;uniform bool capture;uniform vec2 resolution;uniform float peak,light,dissolve;varying vec3 gleam;
#else
uniform vec2 blade;attribute float sideCode;varying vec3 normalV,eye,local,fromCenter;varying vec2 coords;varying float edgeCode;
#endif
void main(){float b=.038+.165*blade.x+.018*blade.y+.027*uv.y;float c=breath.x-.524*blade.x-.064*blade.y;float d=.5-.5*cos(c-.16*sin(c));float e=.0053*(1.-.92*blade.x)*uv.y*uv.y;float a=smoothstep(b,.745+.052*blade.x,open-e*breath.y*d);float f=a*(1.-.075*blade.x);vec3 p=mix(bud,position,f);p.y+=.13*a*(1.-a)*uv.y+.017*uv.y*uv.y*sin(time*.57+blade.y*4.)*a;vec4 mv=modelViewMatrix*vec4(p,1.);vec3 g=mat3(modelViewMatrix)*(p-vec3(0.,1.32,0.));
#ifdef SPARK
float h=float(GLINT_COUNT);float i=mod(float(gl_VertexID)*5.,h);float j=abs(mod(time*.87-i+.5*h,h)-.5*h);vec3 k=normalize(normalMatrix*mix(budN,normal,f));vec3 l=normalize(-mv.xyz);float m=abs(dot(k,l));float o=smoothstep(.06,.94,dot(normalize(g),warmLamp));float q=max(dot(reflect(-l,k),warmLamp),1.-m);float r=(1.-smoothstep(.03,.67,j))*smoothstep(.15,.81,q+.28*o);r*=1.-smoothstep(0.,.16,dissolve);gl_PointSize=clamp((.009+.023*r)*min(resolution.x,resolution.y),2.,76.);gleam=mix(vec3(.57,.91,1.),vec3(1.,.72,.44),o)*r*light*(.92+.36*o+.28*peak);mv.z+=.006;if(capture||r<.002){gl_Position=vec4(2.,2.,2.,1.);return;}
#else
vec3 n=mix(budN,normal,f);normalV=normalMatrix*n;eye= -mv.xyz;local=p;fromCenter=g;coords=uv;edgeCode=sideCode;
#endif
gl_Position=projectionMatrix*mv;}