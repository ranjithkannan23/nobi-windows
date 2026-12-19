var wasm_content;
var data_chunks;
var dataSize;

var replaceFetch = window.replaceFetch = (str) => {
    if (!str || typeof str !== 'string') return str;
    // Don't rewrite local site assets or scripts
    if (str.startsWith("assets/") || str.startsWith("/assets/") || str.startsWith("./assets/") || str.includes(".js") || str.includes(".css") || str.includes(".html")) {
        return str;
    }
    // 1. If dos.zone is requested, redirect to working CDN
    if (str.includes("cdn.dos.zone/vcsky/")) {
        return str.replace("https://cdn.dos.zone/vcsky/", "https://vc.quenq.com/vcsky/");
    }
    // 2. If /vcsky/ relative path is requested, redirect to working CDN
    if (str.startsWith("/vcsky/")) {
        return "https://vc.quenq.com/vcsky/" + str.replace(/^\/vcsky\//, "");
    }
    if (str.includes("/vcsky/")) {
        return "https://vc.quenq.com/vcsky/" + str.split("/vcsky/")[1];
    }
    // 3. If relative asset filename (e.g. 375.mp3, freeway.txd, vc-sky-en-v6.data...)
    if (!str.startsWith("http://") && !str.startsWith("https://") && !str.startsWith("blob:") && !str.startsWith("data:")) {
        const clean = str.replace(/^\.?\/+/, "");
        // Match audio, textures, models, data files
        if (/\.(mp3|wav|txd|dff|col|ide|ipl|dat|raw|sdt|adf|data\.\d+)$/i.test(clean) || /^\d+\.mp3$/i.test(clean)) {
            return "https://vc.quenq.com/vcsky/" + clean;
        }
    }
    return str;
};

// Universal network interceptors to ensure all game assets (cutscene audio, textures) load cleanly
try {
    const originalXhrOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function(method, url, ...rest) {
        if (typeof url === 'string') {
            url = window.replaceFetch(url);
        }
        return originalXhrOpen.call(this, method, url, ...rest);
    };

    const originalFetch = window.fetch;
    window.fetch = function(input, init) {
        if (typeof input === 'string') {
            input = window.replaceFetch(input);
        } else if (input && typeof input === 'object' && input.url) {
            const rewritten = window.replaceFetch(input.url);
            if (rewritten !== input.url) {
                input = new Request(rewritten, input);
            }
        }
        return originalFetch(input, init);
    };
} catch (e) {
    console.warn("[ViceCity Network] Interceptor error:", e);
}

const params = new URLSearchParams(window.location.search);
window.VCSKY = window.VCSKY || {};

let maxFPS = parseInt(params.get('max_fps')) || 30;

window.VCSKY.setConfig = function (cfg = {}) {
    if (typeof cfg.maxFPS === 'number') {
        maxFPS = cfg.maxFPS;
        if (window.Module && window.Module._setFPSLimit) {
            window.Module._setFPSLimit(maxFPS);
            console.log("[Smart Limiter] Locked to " + maxFPS + " FPS");
        }
    }
};

const BASE_PATH = "https://vc.quenq.com/vcsky/";

const isMobile = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
let isTouch = isMobile && window.matchMedia('(pointer: coarse)').matches;
document.body.dataset.isTouch = isTouch ? 1 : 0;

const textDecoder = new TextDecoder();

data_chunks = [
    'vc-sky-en-v6.data.00', 'vc-sky-en-v6.data.01', 'vc-sky-en-v6.data.02',
    'vc-sky-en-v6.data.03', 'vc-sky-en-v6.data.04', 'vc-sky-en-v6.data.05',
    'vc-sky-en-v6.data.06',
];
dataSize = 135355111;
wasm_content = `${BASE_PATH}vc-sky-en-v6.wasm`;


async function loadData() {
    let cache;
    try {
        cache = await caches.open(location.hostname + '-chunks-v2');
    } catch (e) {
        console.error('Failed to open cache:', e);
    }

    let totalDownloaded = 0;

    const processChunk = async (chunkName) => {
        const path = `${BASE_PATH}${chunkName}`;
        if (cache) {
            const cachedResponse = await cache.match(path);
            if (cachedResponse) {
                const buffer = await cachedResponse.arrayBuffer();
                totalDownloaded += buffer.byteLength;
                const percent = Math.min(100, Math.floor((totalDownloaded / dataSize) * 100));
                window.VCSKY.onProgress?.(percent);
                return buffer;
            }
        }

        const response = await fetch(path);
        if (!response.ok || !response.body) {
            throw new Error(`Failed to fetch ${path}: ${response.statusText}`);
        }

        const reader = response.body.getReader();
        const chunks = [];
        let receivedLength = 0;

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            chunks.push(value);
            receivedLength += value.length;
            totalDownloaded += value.length;
            const percent = Math.min(100, Math.floor((totalDownloaded / dataSize) * 100));
            window.VCSKY.onProgress?.(percent);
        }

        const chunkBuffer = new Uint8Array(receivedLength);
        let offset = 0;
        for (const chunk of chunks) {
            chunkBuffer.set(chunk, offset);
            offset += chunk.length;
        }

        if (cache) {
            await cache.put(path, new Response(chunkBuffer.buffer));
        }
        return chunkBuffer.buffer;
    };

    try {
        const promises = data_chunks.map(chunk => processChunk(chunk));
        const chunkBuffers = await Promise.all(promises);
        const finalBuffer = new Uint8Array(dataSize);
        let offset = 0;
        for (const buffer of chunkBuffers) {
            finalBuffer.set(new Uint8Array(buffer), offset);
            offset += buffer.byteLength;
        }
        window.VCSKY.onProgress?.(100);
        return finalBuffer;
    } catch (error) {
        console.error("Failed to download one or more game data chunks.", error);
        setStatus("error");
        throw error;
    }
}

async function startGame(e) {
    if (e?.stopPropagation) e.stopPropagation();

    const dataBuffer = await loadData();

    await new Promise(r => {
        let q = indexedDB.open('/vc-assets/local/userfiles', 21);

        q.onupgradeneeded = e => {
            let db = e.target.result;
            if (!db.objectStoreNames.contains('FILE_DATA')) {
                let s = db.createObjectStore('FILE_DATA');
                s.createIndex('timestamp', 'timestamp', { unique: false });
            }
        };

        q.onsuccess = () => {
            let db = q.result;
            if (!db.objectStoreNames.contains('FILE_DATA')) {
                db.close();
                let del = indexedDB.deleteDatabase('/vc-assets/local/userfiles');
                del.onsuccess = () => r();
                del.onerror = () => r();
                return;
            }
            let tx = db.transaction('FILE_DATA', 'readwrite');
            let s = tx.objectStore('FILE_DATA');
            s.openCursor().onsuccess = e => {
                let c = e.target.result;
                if (!c) return (db.close(), r());
                let k = c.key, v = c.value?.contents;
                if (typeof k === 'string' && k.includes('GTAVCsf') && (!k.endsWith('.b') || (v && v.byteLength > 524288))) {
                    console.warn('Scrubbing invalid save:', k);
                    s.delete(k);
                }
                c.continue();
            };
        };
        q.onerror = () => r();
    });

    setStatus("ready");

    window.VCSKY.launchGame = () => {
        requestAnimationFrame(() => {
            loadGame(dataBuffer);
            window.VCSKY.launchGame = null;
        });
    };
}

function setStatus(text) {
    if (!text) return;
    if (text === "ready") {
        window.VCSKY.onReady?.();
    }
}



async function loadGame(data) {
    var Module = {
        onRuntimeInitialized: () => {
            console.log("[ViceCity Engine] onRuntimeInitialized triggered.");

            if (Module && Module._setFPSLimit) {
                Module._setFPSLimit(maxFPS);
                console.log("[Smart Limiter] Set FPS limit to " + maxFPS + " FPS");
            }

            // 1. Audio Fix: Setup SFX.RAW and Radio Station audio files in MEMFS
            try {
                const audioDir = '/vc-assets/local/audio';

                // Ensure /vc-assets/local/audio directory exists
                try { Module.FS.mkdirTree(audioDir); } catch(e) {}

                // A. Create sfx.raw and uppercase SFX.RAW
                // GTA Vice City's cSampleManager::Initialise() requires opening SFX.RAW.
                // If missing in MEMFS, m_bAudioInitialised is set to false, killing all audio!
                const dummySfx = new Uint8Array(256 * 1024); // 256 KB buffer for sample queries
                const sfxFiles = ['sfx.raw', 'SFX.RAW'];
                for (const sf of sfxFiles) {
                    try { Module.FS.unlink(audioDir + '/' + sf); } catch(e) {}
                    Module.FS.createDataFile(audioDir, sf, dummySfx, true, true, true);
                }

                // Ensure uppercase versions of SDT and cache exist for case-sensitive lookups
                try {
                    const sdt = Module.FS.readFile(audioDir + '/sfx.sdt');
                    try { Module.FS.unlink(audioDir + '/SFX.SDT'); } catch(e) {}
                    Module.FS.createDataFile(audioDir, 'SFX.SDT', sdt, true, true, true);
                } catch(e) {}

                try {
                    const sc = Module.FS.readFile(audioDir + '/sound.cache');
                    try { Module.FS.unlink(audioDir + '/SOUND.CACHE'); } catch(e) {}
                    Module.FS.createDataFile(audioDir, 'SOUND.CACHE', sc, true, true, true);
                } catch(e) {}

                // B. Duplicate/Map flash.adf to all other radio stations so EVERY station plays real 80s music!
                let flashData = null;
                try {
                    flashData = Module.FS.readFile(audioDir + '/flash.adf');
                } catch(e) {
                    console.warn("[ViceCity Audio] flash.adf not loaded yet or missing:", e);
                }

                if (flashData && flashData.length > 0) {
                    console.log("[ViceCity Audio] flash.adf loaded (" + flashData.length + " bytes). Populating radio stations...");
                    try { Module.FS.unlink(audioDir + '/FLASH.ADF'); } catch(e) {}
                    Module.FS.createDataFile(audioDir, 'FLASH.ADF', flashData, true, true, true);

                    const radioStations = [
                        'emotion.adf', 'espant.adf', 'fever.adf',
                        'kchat.adf', 'vcpr.adf', 'vrock.adf', 'wave.adf', 'wild.adf', 'police.adf'
                    ];

                    for (const st of radioStations) {
                        try {
                            try { Module.FS.unlink(audioDir + '/' + st); } catch(e) {}
                            Module.FS.createDataFile(audioDir, st, flashData, true, true, true);

                            const stUpper = st.toUpperCase();
                            try { Module.FS.unlink(audioDir + '/' + stUpper); } catch(e) {}
                            Module.FS.createDataFile(audioDir, stUpper, flashData, true, true, true);
                        } catch(stErr) {
                            console.warn('[ViceCity Audio] Error linking station ' + st, stErr);
                        }
                    }
                    console.log("[ViceCity Audio] All 9 radio stations successfully initialized with 80s music!");
                }
            } catch (err) {
                console.error("[ViceCity Audio] Error during audio setup:", err);
            }

            // MOD MANAGER INJECTION WITH gta3.dir PATCHING
            try {
                if (window.VCSKY && window.VCSKY.activeMods && window.VCSKY.activeMods.length > 0) {
                    console.log("[Mod Manager] =========================================");
                    console.log(`[Mod Manager] Injecting ${window.VCSKY.activeMods.length} files...`);

                    window.VCSKY.activeMods.forEach(mod => {
                        let targetPath = '/vc-assets/local/models/gta3.img/' + mod.filename;

                        if (mod.filename.endsWith('.bmp') || mod.filename.endsWith('.png') || mod.filename.endsWith('.jpg')) {
                            targetPath = '/vc-assets/local/skins/' + mod.filename;
                        }

                        try {
                            // Unlink vanilla file to clear MEMFS subarray pointer
                            try { Module.FS.unlink(targetPath); } catch (e) { }

                            // Write Mod Data
                            Module.FS.writeFile(targetPath, new Uint8Array(mod.data));

                            // CRITICAL: If we replaced a file in gta3.img, we MUST patch gta3.dir
                            // so the engine knows the new file size and allocates enough memory!
                            if (targetPath.includes('gta3.img')) {
                                const dirPath = '/vc-assets/local/models/gta3.dir';
                                const dirData = Module.FS.readFile(dirPath);
                                const dataView = new DataView(dirData.buffer, dirData.byteOffset, dirData.byteLength);

                                // GTA VC calculates file sizes in "sectors" (1 sector = 2048 bytes)
                                const sectorSize = Math.ceil(mod.size / 2048);

                                let patched = false;
                                // gta3.dir entries are exactly 32 bytes each: [offset:4] [size:4] [name:24]
                                for (let i = 0; i < dirData.length; i += 32) {
                                    let name = "";
                                    for (let j = 0; j < 24; j++) {
                                        const charCode = dirData[i + 8 + j];
                                        if (charCode === 0) break; // null terminator
                                        name += String.fromCharCode(charCode);
                                    }

                                    if (name.toLowerCase() === mod.filename) {
                                        // Update the size integer (bytes 4-7 of the entry)
                                        dataView.setUint32(i + 4, sectorSize, true); // true = little-endian
                                        patched = true;
                                        console.log(`[Mod Manager] Patched gta3.dir: ${name} -> updated to ${sectorSize} sectors.`);
                                        break;
                                    }
                                }

                                if (patched) {
                                    Module.FS.writeFile(dirPath, dirData); // Save patched TOC back to RAM
                                } else {
                                    console.warn(`[Mod Manager] Notice: ${mod.filename} wasn't found in gta3.dir. (This is fine if it's a brand new custom file)`);
                                }
                            }

                            console.log(`[Mod Manager] Success: [${mod.filename}]`);
                        } catch (err) {
                            console.error(`[Mod Manager] Error writing [${mod.filename}]`, err);
                        }
                    });

                    // Release JS memory array to prevent Out-Of-Memory crashes
                    window.VCSKY.activeMods = [];
                    console.log("[Mod Manager] =========================================");
                }
            } catch (e) {
                console.error("[Mod Manager] FATAL ERROR:", e);
            }
        },
        mainCalled: () => {
            try {
                try { Module.FS.unlink("/vc-assets/local/revc.ini"); } catch (e) {}
                Module.FS.writeFile("/vc-assets/local/revc.ini", revc_ini);
            } catch (e) {
                console.error('mainCalled error:', e);
            }
        },
        syncRevcIni: () => {
            try {
                const path = Module.FS.lookupPath("/vc-assets/local/revc.ini");
                if (path && path.node && path.node.contents) {
                    localStorage.setItem('vcsky.revc.ini', textDecoder.decode(path.node.contents));
                }
            } catch (e) {
                console.error('syncRevcIni error:', e);
            }
        },
        preRun: [
            () => {
                // Apply the Framelimiter explicitly right before the Wasm loop starts executing
                if (window.Module && window.Module._setFPSLimit) {
                    window.Module._setFPSLimit(maxFPS);
                }
            }
        ],
        postRun: [],
        print: (...args) => null,
        printErr: (msg) => {
            if (typeof msg === 'string' && (msg.indexOf('mpg123') !== -1 || msg.indexOf('layer3.c') !== -1)) {
                return;
            }
            console.error(msg);
        },
        getPreloadedPackage: () => {
            return data.buffer;
        },
        canvas: function () {
            const canvas = document.getElementById('canvas');
            canvas.addEventListener('webglcontextlost', (e) => {
                alert("WebGL context lost. Please reload the page.")
                e.preventDefault();
            });
            return canvas;
        }(),
        setStatus,
        totalDependencies: 0,
        monitorRunDependencies: (num) => {
            Module.totalDependencies = Math.max(Module.totalDependencies, num);
            Module.setStatus(`Preparing... (${Module.totalDependencies - num}/${Module.totalDependencies})`);
        },
        hotelMission: () => { },
    };
    Module.log = Module.print;
    Module.instantiateWasm = async (
        info,
        receiveInstance,
    ) => {
        const wasm = await (await fetch(wasm_content)).arrayBuffer();
        const module = await WebAssembly.instantiate(wasm, info);
        return receiveInstance(module.instance, module);
    };
    window.onerror = (message) => {
        Module.setStatus(`Error: ${message}`);
    };
    Module.arguments = window.location.search
        .slice(1)
        .split('&')
        .filter(Boolean)
        .map(decodeURIComponent);
    window.onbeforeunload = function (event) {
        event.preventDefault();
        return '';
    };

    window.Module = Module;
    const version = "1.1.2";
    const script = document.createElement('script');
    script.async = true;
    script.src = 'assets/js/index.js?v=' + version;
    document.body.appendChild(script);

    document.body.classList.add('gameIsStarted');

    if (isTouch) {
        const canvas = document.getElementById('canvas');
        if (canvas) {
            canvas.requestPointerLock = () => { }; // Block the request
        }
    }

    if (isTouch && typeof GamepadEmulator !== 'undefined') {
        try {
            const moveTarget = document.querySelector('.touch-control.move') || document.getElementById('move');
            const lookTarget = document.querySelector('.touch-control.look') || document.getElementById('look');
            if (moveTarget && lookTarget) {
                const emulator = new GamepadEmulator();
                emulator.AddEmulatedGamepad(null, true);
                const gamepadEmulatorConfig = {
                    directions: { up: true, down: true, left: true, right: true },
                    dragDistance: 100,
                    tapTarget: moveTarget,
                    lockTargetWhilePressed: true,
                    xAxisIndex: 0,
                    yAxisIndex: 1,
                    swapAxes: false,
                    invertX: false,
                    invertY: false,
                };
                emulator.AddDisplayJoystickEventListeners(0, [gamepadEmulatorConfig]);
                const gamepadEmulatorConfig1 = {
                    directions: { up: true, down: true, left: true, right: true },
                    dragDistance: 100,
                    tapTarget: lookTarget,
                    lockTargetWhilePressed: true,
                    xAxisIndex: 2,
                    yAxisIndex: 3,
                    swapAxes: false,
                    invertX: false,
                    invertY: false,
                };
                emulator.AddDisplayJoystickEventListeners(0, [gamepadEmulatorConfig1]);

                const bindTouchBtn = (btnIdx, sel) => {
                    const el = document.querySelector(sel);
                    if (el) emulator.AddDisplayButtonEventListeners(0, [{ buttonIndex: btnIdx, lockTargetWhilePressed: false, tapTarget: el }]);
                };
                bindTouchBtn(9, '.touch-control.menu');
                bindTouchBtn(3, '.touch-control.car.getIn');
                bindTouchBtn(0, '.touch-control.run');
                bindTouchBtn(1, '.touch-control.fist');
                bindTouchBtn(5, '.touch-control.drift');
                bindTouchBtn(2, '.touch-control.jump');
                bindTouchBtn(4, '.touch-control.mobile');
                bindTouchBtn(11, '.touch-control.job');
                bindTouchBtn(4, '.touch-control.radio');
                bindTouchBtn(7, '.touch-control.weapon');
                bindTouchBtn(8, '.touch-control.camera');
                bindTouchBtn(10, '.touch-control.horn');
            }
        } catch (e) {
            console.warn("[Touch Controls] Gamepad emulator initialization skipped:", e);
        }
    }
}

const revc_iniDefault = `
[VideoMode]
Width=800
Height=600
Depth=32
Subsystem=0
Windowed=0
[Controller]
HeadBob1stPerson=0
HorizantalMouseSens=0.002500
InvertMouseVertically=1
DisableMouseSteering=1
Vibration=0
Method=${isTouch ? '1' : '0'}
InvertPad=0
JoystickName=
PadButtonsInited=0
[Audio]
SfxVolume=64
MusicVolume=64
MP3BoostVolume=1
Radio=2
SpeakerType=0
Provider=0
DynamicAcoustics=1
[Display]
Brightness=256
DrawDistance=1.800000
Subtitles=1
ShowHud=1
RadarMode=0
ShowLegends=1
PedDensity=1.200000
CarDensity=1.200000
CutsceneBorders=1
FreeCam=0
[Graphics]
AspectRatio=0
VSync=1
Trails=1
FrameLimiter=1
MultiSampling=0
IslandLoading=0
PS2AlphaTest=1
ColourFilter=2
MotionBlur=0
VehiclePipeline=0
NeoRimLight=0
NeoLightMaps=0
NeoRoadGloss=0
[General]
SkinFile=$$""
Language=0
DrawVersionText=0
NoMovies=0
[CustomPipesValues]
PostFXIntensity=1.000000
NeoVehicleShininess=1.000000
NeoVehicleSpecularity=1.000000
RimlightMult=1.000000
LightmapMult=1.000000
GlossMult=1.000000
[Rendering]
BackfaceCulling=1
NewRenderer=1
[Draw]
ProperScaling=1
FixRadar=1
FixSprites=1
[Bindings]
PED_FIREWEAPON=mouse:LEFT,2ndKbd:PAD5
PED_CYCLE_WEAPON_RIGHT=2ndKbd:PADENTER,mouse:WHLDOWN,kbd:E
PED_CYCLE_WEAPON_LEFT=kbd:PADDEL,mouse:WHLUP,2ndKbd:Q
GO_FORWARD=kbd:UP,2ndKbd:W
GO_BACK=kbd:DOWN,2ndKbd:S
GO_LEFT=2ndKbd:A,kbd:LEFT
GO_RIGHT=kbd:RIGHT,2ndKbd:D
PED_SNIPER_ZOOM_IN=kbd:PGUP,2ndKbd:Z,mouse:WHLUP
PED_SNIPER_ZOOM_OUT=kbd:PGDN,2ndKbd:X,mouse:WHLDOWN
VEHICLE_ENTER_EXIT=kbd:ENTER,2ndKbd:F
CAMERA_CHANGE_VIEW_ALL_SITUATIONS=kbd:HOME,2ndKbd:V
PED_JUMPING=kbd:RCTRL,2ndKbd:SPC
PED_SPRINT=2ndKbd:LSHIFT,kbd:RSHIFT
PED_LOOKBEHIND=2ndKbd:CAPSLK,mouse:MIDDLE,kbd:PADINS
PED_DUCK=kbd:C
PED_ANSWER_PHONE=kbd:TAB
VEHICLE_FIREWEAPON=kbd:PADINS,2ndKbd:LCTRL,mouse:LEFT
VEHICLE_ACCELERATE=2ndKbd:W
VEHICLE_BRAKE=2ndKbd:S
VEHICLE_CHANGE_RADIO_STATION=kbd:INS,2ndKbd:R
VEHICLE_HORN=2ndKbd:LSHIFT,kbd:RSHIFT
TOGGLE_SUBMISSIONS=kbd:PLUS,2ndKbd:CAPSLK
VEHICLE_HANDBRAKE=kbd:RCTRL,2ndKbd:SPC,mouse:RIGHT
PED_1RST_PERSON_LOOK_LEFT=kbd:PADLEFT
PED_1RST_PERSON_LOOK_RIGHT=kbd:PADHOME
VEHICLE_LOOKLEFT=kbd:PADEND,2ndKbd:Q
VEHICLE_LOOKRIGHT=kbd:PADDOWN,2ndKbd:E
VEHICLE_LOOKBEHIND=mouse:MIDDLE
VEHICLE_TURRETLEFT=kbd:PADLEFT
VEHICLE_TURRETRIGHT=kbd:PAD5
VEHICLE_TURRETUP=kbd:PADPGUP,2ndKbd:UP
VEHICLE_TURRETDOWN=kbd:PADRIGHT,2ndKbd:DOWN
PED_CYCLE_TARGET_LEFT=kbd:[,2ndKbd:PADEND
PED_CYCLE_TARGET_RIGHT=2ndKbd:],kbd:PADDOWN
PED_CENTER_CAMERA_BEHIND_PLAYER=kbd:#
PED_LOCK_TARGET=kbd:DEL,mouse:RIGHT,2ndKbd:PADRIGHT
NETWORK_TALK=kbd:T
PED_1RST_PERSON_LOOK_UP=kbd:PADPGUP
PED_1RST_PERSON_LOOK_DOWN=kbd:PADUP
_CONTROLLERACTION_36=
TOGGLE_DPAD=
SWITCH_DEBUG_CAM_ON=
TAKE_SCREEN_SHOT=
SHOW_MOUSE_POINTER_TOGGLE=
UNKNOWN_ACTION=
`;

const revc_ini = (() => {
    let cached = localStorage.getItem('vcsky.revc.ini');
    if (cached) {
        // Enforce FrameLimiter=1 to prevent physics desync & cutscene hangs in reVC
        cached = cached
            .replace(/Radio=\d+/g, 'Radio=2')
            .replace(/MusicVolume=\d+/g, 'MusicVolume=64')
            .replace(/SfxVolume=\d+/g, 'SfxVolume=64')
            .replace(/MP3BoostVolume=\d+/g, 'MP3BoostVolume=1')
            .replace(/FrameLimiter=\d+/g, 'FrameLimiter=1');
        if (!cached.includes('FrameLimiter=1')) {
            cached = cached.replace(/\[Graphics\]/, '[Graphics]\nFrameLimiter=1');
        }
        try { localStorage.setItem('vcsky.revc.ini', cached); } catch (e) {}
        return cached;
    }
    return revc_iniDefault;
})();

window.VCSKY.start = function () {
    startGame(null);
    
};