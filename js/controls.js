// ============================
// Controls - Keyboard + Touch
// ============================

export class Controls {
    constructor() {
        this.moveVector = { x: 0, z: 0 };
        this.keys = {};
        this.isMobile = this._detectMobile();
        this.joystickActive = false;
        this.joystickStartX = 0;
        this.joystickStartY = 0;

        this._setupKeyboard();
        if (this.isMobile) {
            this._setupJoystick();
        }
    }

    _detectMobile() {
        return ('ontouchstart' in window) ||
            (navigator.maxTouchPoints > 0) ||
            (window.innerWidth <= 768);
    }

    _setupKeyboard() {
        window.addEventListener('keydown', (e) => {
            this.keys[e.code] = true;
        });
        window.addEventListener('keyup', (e) => {
            this.keys[e.code] = false;
        });
    }

    _setupJoystick() {
        const zone = document.getElementById('joystick-zone');
        const thumb = document.getElementById('joystick-thumb');
        const base = document.getElementById('joystick-base');
        if (!zone) return;

        zone.style.display = 'block';
        const maxDist = 40;

        const getCenter = () => {
            const rect = base.getBoundingClientRect();
            return {
                x: rect.left + rect.width / 2,
                y: rect.top + rect.height / 2
            };
        };

        zone.addEventListener('touchstart', (e) => {
            e.preventDefault();
            this.joystickActive = true;
            const touch = e.touches[0];
            this.joystickStartX = touch.clientX;
            this.joystickStartY = touch.clientY;
        }, { passive: false });

        zone.addEventListener('touchmove', (e) => {
            e.preventDefault();
            if (!this.joystickActive) return;
            const touch = e.touches[0];
            const center = getCenter();
            let dx = touch.clientX - center.x;
            let dy = touch.clientY - center.y;

            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist > maxDist) {
                dx = (dx / dist) * maxDist;
                dy = (dy / dist) * maxDist;
            }

            thumb.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;

            this.moveVector.x = dx / maxDist;
            this.moveVector.z = dy / maxDist;
        }, { passive: false });

        const endTouch = () => {
            this.joystickActive = false;
            thumb.style.transform = 'translate(-50%, -50%)';
            this.moveVector.x = 0;
            this.moveVector.z = 0;
        };

        zone.addEventListener('touchend', endTouch);
        zone.addEventListener('touchcancel', endTouch);
    }

    update() {
        if (this.joystickActive) return;

        let x = 0, z = 0;

        if (this.keys['KeyW'] || this.keys['ArrowUp']) z -= 1;
        if (this.keys['KeyS'] || this.keys['ArrowDown']) z += 1;
        if (this.keys['KeyA'] || this.keys['ArrowLeft']) x -= 1;
        if (this.keys['KeyD'] || this.keys['ArrowRight']) x += 1;

        // Normalize
        const len = Math.sqrt(x * x + z * z);
        if (len > 0) {
            x /= len;
            z /= len;
        }

        this.moveVector.x = x;
        this.moveVector.z = z;
    }
}
