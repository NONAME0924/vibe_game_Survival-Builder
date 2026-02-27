// ============================
// Scene Manager - Three.js Setup
// ============================

import * as THREE from 'three';

export class SceneManager {
    constructor(canvas) {
        this.canvas = canvas;

        // Renderer
        this.renderer = new THREE.WebGLRenderer({
            canvas,
            antialias: true,
            alpha: false
        });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.2;

        // Scene
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x87CEEB);
        this.scene.fog = new THREE.FogExp2(0x87CEEB, 0.008);
        this.activeScene = this.scene; // which scene to render

        // Camera (third-person)
        this.camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 500);
        this.cameraOffset = new THREE.Vector3(0, 12, 16);
        this.cameraLookOffset = new THREE.Vector3(0, 1, 0);
        this.cameraTarget = new THREE.Vector3();
        this.cameraPosition = new THREE.Vector3();

        // Lighting
        this._setupLighting();

        // Sky
        this._setupSky();

        // Resize
        window.addEventListener('resize', () => this._onResize());
    }

    _setupLighting() {
        // Ambient
        const ambient = new THREE.AmbientLight(0xfff5e6, 0.6);
        this.scene.add(ambient);

        // Hemisphere
        const hemi = new THREE.HemisphereLight(0x87CEEB, 0x3d6b2e, 0.4);
        this.scene.add(hemi);

        // Directional (sun)
        this.sunLight = new THREE.DirectionalLight(0xfff0d4, 1.2);
        this.sunLight.position.set(50, 80, 30);
        this.sunLight.castShadow = true;
        this.sunLight.shadow.mapSize.width = 2048;
        this.sunLight.shadow.mapSize.height = 2048;
        this.sunLight.shadow.camera.near = 0.5;
        this.sunLight.shadow.camera.far = 200;
        this.sunLight.shadow.camera.left = -80;
        this.sunLight.shadow.camera.right = 80;
        this.sunLight.shadow.camera.top = 80;
        this.sunLight.shadow.camera.bottom = -80;
        this.sunLight.shadow.bias = -0.001;
        this.scene.add(this.sunLight);
    }

    _setupSky() {
        // Simple gradient sky dome
        const skyGeo = new THREE.SphereGeometry(250, 32, 15);
        const skyMat = new THREE.ShaderMaterial({
            uniforms: {
                topColor: { value: new THREE.Color(0x4a90d9) },
                bottomColor: { value: new THREE.Color(0xc8e6ff) },
                offset: { value: 20 },
                exponent: { value: 0.6 }
            },
            vertexShader: `
                varying vec3 vWorldPosition;
                void main() {
                    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
                    vWorldPosition = worldPosition.xyz;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: `
                uniform vec3 topColor;
                uniform vec3 bottomColor;
                uniform float offset;
                uniform float exponent;
                varying vec3 vWorldPosition;
                void main() {
                    float h = normalize(vWorldPosition + offset).y;
                    gl_FragColor = vec4(mix(bottomColor, topColor, max(pow(max(h, 0.0), exponent), 0.0)), 1.0);
                }
            `,
            side: THREE.BackSide
        });
        const sky = new THREE.Mesh(skyGeo, skyMat);
        this.scene.add(sky);
    }

    updateCamera(playerPosition, delta) {
        // Smooth third-person follow
        const targetPos = playerPosition.clone().add(this.cameraOffset);
        const lookAt = playerPosition.clone().add(this.cameraLookOffset);

        this.cameraPosition.lerp(targetPos, 1 - Math.pow(0.01, delta));
        this.cameraTarget.lerp(lookAt, 1 - Math.pow(0.01, delta));

        this.camera.position.copy(this.cameraPosition);
        this.camera.lookAt(this.cameraTarget);
    }

    setActiveScene(scene) {
        this.activeScene = scene;
    }

    render() {
        this.renderer.render(this.activeScene, this.camera);
    }

    _onResize() {
        const w = window.innerWidth;
        const h = window.innerHeight;
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(w, h);
    }
}
