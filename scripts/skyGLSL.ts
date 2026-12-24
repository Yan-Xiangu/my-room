// パノラマの太陽を平行光源の向きに合わせる
export const skyGLSL = /* glsl */`
  uniform sampler2D panorama;
  uniform vec3 sunDir;
  vec3 panoramaAt(vec3 ray) {
    float elev = asin(clamp(ray.y,-1.,1.));
    float azi = atan(ray.z,ray.x)-atan(sunDir.z,sunDir.x);
    float sunHeight = asin(sunDir.y);
    float tilt = (sunHeight-.0399)*(1.-smoothstep(sunHeight,1.55,elev));
    return textureLod(panorama,vec2(.60034+azi*.15915494,.5+(elev-tilt)*.31830989),0.).rgb;
  }
`
