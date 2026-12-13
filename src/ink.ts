import * as THREE from 'three';

// One full-screen pass. Linearized depth distinguishes silhouettes from
// painted texture detail, and the second difference ignores sloping terrain.
export class Ink {
  private target = new THREE.WebGLRenderTarget(1, 1, {
    depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType),
    colorSpace: THREE.SRGBColorSpace,
    samples: 2,
  });
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private uniforms = {
    worldFromClip: { value: new THREE.Matrix4() },
    clock: { value: 0 },
    art: { value: this.target.texture },
    depthMap: { value: this.target.depthTexture },
    stepUV: { value: new THREE.Vector2() },
    clip: { value: new THREE.Vector2() },
  };
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: this.uniforms, depthTest: false, depthWrite: false,
    vertexShader: `
      varying vec2 coord;
      void main() {
        coord = uv;
        gl_Position = vec4(position.xy, 0., 1.);
      }
    `,
    fragmentShader: `
      varying vec2 coord;
      uniform sampler2D art, depthMap;
      uniform vec2 stepUV, clip;
      uniform mat4 worldFromClip;
      uniform float clock;
      float eyeDepth(vec2 p) {
        float d = texture2D(depthMap, p).r;
        return clip.x * clip.y / mix(clip.y, clip.x, d);
      }
      void main() {
        vec2 x = vec2(stepUV.x, 0.), y = vec2(0., stepUV.y);
        float z = eyeDepth(coord);
        vec2 edges = 2. * z - vec2(eyeDepth(coord+x)+eyeDepth(coord-x),
                                    eyeDepth(coord+y)+eyeDepth(coord-y));
        float jump = max(edges.x, edges.y) / max(z, 6.);
        float line = smoothstep(.005, .034, jump);
        vec3 rgb = texture2D(art, coord).rgb;
        float lum = dot(rgb, vec3(.2126, .7152, .0722));
        // Cool skylight. Keep the greens and golds of emitted light.
        rgb = mix(vec3(lum), rgb, .9);
        rgb = max(vec3(0.), rgb - .005) + vec3(.003,.003,.014);
        rgb = mix(rgb, vec3(.002,.002,.01), line * .035);
        // Short-range contact shadows soften the joints between pieces.
        vec2 radius = stepUV * clamp(210. / z, 2., 10.);
        float shade = 0.;
        for (int i=0;i<6;i++) {
          float a = float(i)*1.0472;
          float delta = z-eyeDepth(coord+radius*vec2(cos(a),sin(a)));
          shade += smoothstep(.005,.012,delta/z)*(1.-smoothstep(.5,1.8,delta));
        }
        rgb *= 1. - shade * .094;
        // Project soft cloud shadows in world space so camera motion never drags them.
        vec4 wp = worldFromClip * vec4(coord*2.-1., texture2D(depthMap,coord).r*2.-1., 1.);
        vec2 q = wp.xz / wp.w - clock * vec2(.63,.32);
        float clouds = sin(q.x*.19) + cos(q.y*.25) + .56*sin(dot(q,vec2(.31,.23)));
        rgb *= 1. - vec3(.16,.13,.07)*smoothstep(.61,1.93,clouds);
        vec2 p = coord - .5;
        rgb *= 1. - .11 * dot(p,p);
        gl_FragColor = vec4(rgb, 1.);
        #include <colorspace_fragment>
      }
    `,
  }));

  resize(w: number, h: number, dpr: number) {
    this.target.setSize(Math.floor(w * dpr), Math.floor(h * dpr));
    this.uniforms.stepUV.value.set(1 / w, 1 / h);
  }

  draw(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, time: number) {
    this.uniforms.clip.value.set(camera.near, camera.far);
    renderer.setRenderTarget(this.target);
    renderer.render(scene, camera);
    this.uniforms.worldFromClip.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    this.uniforms.clock.value = time;
    renderer.setRenderTarget(null);
    renderer.render(this.quad, this.camera);
  }
}
