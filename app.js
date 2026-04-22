const canvas = document.querySelector("#panorama");
const shell = document.querySelector(".viewer-shell");
const fileInput = document.querySelector("#fileInput");
const assetName = document.querySelector("#assetName");
const zoomLabel = document.querySelector("#zoomLabel");
const zoomInput = document.querySelector("#zoomInput");
const resetButton = document.querySelector("#resetButton");
const fullscreenButton = document.querySelector("#fullscreenButton");
const openImageButton = document.querySelector("#openImageButton");
const statusMessage = document.querySelector("#statusMessage");
const toggleCreatorButton = document.querySelector("#toggleCreatorButton");
const viralPromptButton = document.querySelector("#viralPromptButton");
const createAdButton = document.querySelector("#createAdButton");
const createStoryButton = document.querySelector("#createStoryButton");
const imagePrompt = document.querySelector("#imagePrompt");
const videoProgress = document.querySelector("#videoProgress");
const videoDownload = document.querySelector("#videoDownload");

const DEFAULT_IMAGE = "assets/gpt-image-2-panorama.png";
const RATIO = 2;
const RATIO_TOLERANCE = 0.02;
const MIN_FOV = 35;
const BASE_FOV = 90;
const MAX_FOV = 125;
const DEFAULT_ZOOM = 35;
const VIDEO_WIDTH = 720;
const VIDEO_HEIGHT = 1280;
const VIDEO_FPS = 30;
const VIDEO_DURATION = 12000;
const VIRAL_STORY_PROMPT = "POV viral en panorama 360: [decris le lieu + les personnages + le conflit visuel], moment inattendu, ambiance cinematographique, detail cache a decouvrir. Storytelling TikTok: accroche forte en 2 secondes, cuts rapides, arrets sur image sur les indices, reveal progressif, twist final, question ouverte pour pousser les commentaires.";
const SUPPORTED_EXTENSIONS = new Set(["png", "jpg", "jpeg", "webp", "gif", "bmp", "avif", "svg", "tif", "tiff"]);
const state = {
  yaw: 0,
  pitch: 0,
  zoom: DEFAULT_ZOOM,
  fov: zoomToFov(DEFAULT_ZOOM),
  dragging: false,
  lastX: 0,
  lastY: 0,
  velocityX: 0,
  velocityY: 0,
  texture: null,
  imageUrl: null,
  videoUrl: null,
  videoSource: null,
  videoWidth: 0,
  videoHeight: 0,
  recording: false,
  maxTextureSize: 0,
};

const gl = canvas.getContext("webgl", { antialias: true, alpha: false });

if (!gl) {
  assetName.textContent = "WebGL is not available in this browser";
  throw new Error("WebGL unavailable");
}

state.maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);
shell.classList.add("is-empty");

const vertexShaderSource = `
  attribute vec3 aPosition;
  attribute vec2 aUv;
  uniform mat4 uProjection;
  uniform mat4 uView;
  varying vec2 vUv;

  void main() {
    vUv = aUv;
    gl_Position = uProjection * uView * vec4(aPosition, 1.0);
  }
`;

const fragmentShaderSource = `
  precision mediump float;
  uniform sampler2D uTexture;
  varying vec2 vUv;

  void main() {
    gl_FragColor = texture2D(uTexture, vUv);
  }
`;

const program = createProgram(vertexShaderSource, fragmentShaderSource);
const locations = {
  position: gl.getAttribLocation(program, "aPosition"),
  uv: gl.getAttribLocation(program, "aUv"),
  projection: gl.getUniformLocation(program, "uProjection"),
  view: gl.getUniformLocation(program, "uView"),
  texture: gl.getUniformLocation(program, "uTexture"),
};

const geometry = createSphereGeometry(80, 96, 48);
const positionBuffer = createBuffer(gl.ARRAY_BUFFER, new Float32Array(geometry.positions));
const uvBuffer = createBuffer(gl.ARRAY_BUFFER, new Float32Array(geometry.uvs));
const indexBuffer = createBuffer(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(geometry.indices));

gl.useProgram(program);
gl.enableVertexAttribArray(locations.position);
gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
gl.vertexAttribPointer(locations.position, 3, gl.FLOAT, false, 0, 0);

gl.enableVertexAttribArray(locations.uv);
gl.bindBuffer(gl.ARRAY_BUFFER, uvBuffer);
gl.vertexAttribPointer(locations.uv, 2, gl.FLOAT, false, 0, 0);

gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
gl.uniform1i(locations.texture, 0);
gl.clearColor(0.02, 0.03, 0.035, 1);

loadTexture(DEFAULT_IMAGE, "GPT Image 2 panorama");
setZoom(DEFAULT_ZOOM);
bindControls();
requestAnimationFrame(render);

function bindControls() {
  canvas.addEventListener("pointerdown", (event) => {
    state.dragging = true;
    state.lastX = event.clientX;
    state.lastY = event.clientY;
    state.velocityX = 0;
    state.velocityY = 0;
    canvas.setPointerCapture(event.pointerId);
  });

  canvas.addEventListener("pointermove", (event) => {
    if (!state.dragging) {
      return;
    }

    const dx = event.clientX - state.lastX;
    const dy = event.clientY - state.lastY;
    state.lastX = event.clientX;
    state.lastY = event.clientY;
    state.yaw -= dx * 0.0048;
    state.pitch = clamp(state.pitch - dy * 0.0048, -1.45, 1.45);
    state.velocityX = dx * 0.0009;
    state.velocityY = dy * 0.0009;
  });

  canvas.addEventListener("pointerup", (event) => {
    state.dragging = false;
    canvas.releasePointerCapture(event.pointerId);
  });

  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    const direction = event.deltaY > 0 ? -1 : 1;
    setZoom(state.zoom + direction * Math.min(12, Math.max(2, Math.abs(event.deltaY) * 0.04)));
  }, { passive: false });

  zoomInput.addEventListener("input", () => {
    setZoom(Number(zoomInput.value));
  });

  resetButton.addEventListener("click", () => {
    state.yaw = 0;
    state.pitch = 0;
    state.velocityX = 0;
    state.velocityY = 0;
    setZoom(DEFAULT_ZOOM);
  });

  fullscreenButton.addEventListener("click", () => {
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      shell.requestFullscreen();
    }
  });

  openImageButton.addEventListener("click", () => {
    fileInput.click();
  });

  toggleCreatorButton.addEventListener("click", () => {
    shell.classList.toggle("show-creator");
  });

  viralPromptButton.addEventListener("click", () => {
    imagePrompt.value = buildViralStoryPrompt(imagePrompt.value);
    showStatus("Prompt storytelling viral généré.");
  });

  createAdButton.addEventListener("click", () => {
    createSocialVideo("ad");
  });

  createStoryButton.addEventListener("click", () => {
    createSocialVideo("story");
  });

  fileInput.addEventListener("change", () => {
    const [file] = fileInput.files;
    if (file && isSupportedImageFile(file)) {
      openImageFile(file);
    } else if (file) {
      showWarning("Format non reconnu. Essayez PNG, JPEG, WebP, GIF, AVIF, BMP ou SVG.");
    }
    fileInput.value = "";
  });

  window.addEventListener("dragover", (event) => {
    event.preventDefault();
    shell.classList.add("is-dragging");
  });

  window.addEventListener("dragleave", (event) => {
    if (event.clientX === 0 && event.clientY === 0) {
      shell.classList.remove("is-dragging");
    }
  });

  window.addEventListener("drop", (event) => {
    event.preventDefault();
    shell.classList.remove("is-dragging");
    const [file] = event.dataTransfer.files;
    if (file && isSupportedImageFile(file)) {
      openImageFile(file);
    } else if (file) {
      showWarning("Format non reconnu. Essayez PNG, JPEG, WebP, GIF, AVIF, BMP ou SVG.");
    }
  });

  window.addEventListener("resize", resizeCanvas);
}

function openImageFile(file) {
  if (state.imageUrl) {
    URL.revokeObjectURL(state.imageUrl);
  }
  showStatus(`Lecture de ${file.name}...`);
  state.imageUrl = URL.createObjectURL(file);
  loadTexture(state.imageUrl, file.name);
}

function loadTexture(src, label) {
  const image = new Image();
  image.onload = () => {
    const originalWidth = image.naturalWidth || image.width;
    const originalHeight = image.naturalHeight || image.height;
    const ratio = originalWidth / originalHeight;

    if (!Number.isFinite(ratio) || originalWidth < 1 || originalHeight < 1) {
      showWarning(`Impossible de lire les dimensions de ${label}.`);
      return;
    }

    if (Math.abs(ratio - RATIO) > RATIO_TOLERANCE) {
      showWarning(`${label} fait ${originalWidth} x ${originalHeight}. Il faut une image 2:1.`);
      return;
    }

    const prepared = prepareTextureSource(image, originalWidth, originalHeight);
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, prepared.source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    if (state.texture) {
      gl.deleteTexture(state.texture);
    }
    state.texture = texture;
    state.videoSource = prepared.source;
    state.videoWidth = prepared.width;
    state.videoHeight = prepared.height;
    assetName.textContent = `${label} (${originalWidth} x ${originalHeight})`;
    shell.classList.remove("is-empty");
    const scaledText = prepared.scaled ? ` Redimensionnée pour WebGL: ${prepared.width} x ${prepared.height}.` : "";
    showStatus(`Image 2:1 importée.${scaledText}`);
  };
  image.onerror = () => {
    showWarning(`Impossible de charger ${label}. Le navigateur ne décode peut-être pas ce format.`);
  };
  image.src = src;
}

function prepareTextureSource(image, width, height) {
  if (width <= state.maxTextureSize && height <= state.maxTextureSize) {
    return { source: image, width, height, scaled: false };
  }

  const scale = Math.min(state.maxTextureSize / width, state.maxTextureSize / height);
  const targetWidth = Math.max(2, Math.floor(width * scale));
  const targetHeight = Math.max(1, Math.floor(targetWidth / RATIO));
  const textureCanvas = document.createElement("canvas");
  textureCanvas.width = targetWidth;
  textureCanvas.height = targetHeight;
  const context = textureCanvas.getContext("2d");
  context.drawImage(image, 0, 0, targetWidth, targetHeight);
  return { source: textureCanvas, width: targetWidth, height: targetHeight, scaled: true };
}

function isSupportedImageFile(file) {
  if (file.type && file.type.startsWith("image/")) {
    return true;
  }

  const extension = file.name.split(".").pop()?.toLowerCase();
  return Boolean(extension && SUPPORTED_EXTENSIONS.has(extension));
}

function showStatus(message) {
  statusMessage.textContent = message;
  statusMessage.classList.remove("is-warning");
}

function showWarning(message) {
  statusMessage.textContent = message;
  statusMessage.classList.add("is-warning");
  assetName.textContent = message;
  if (!state.texture) {
    shell.classList.add("is-empty");
  }
}

async function createSocialVideo(mode) {
  if (state.recording) {
    return;
  }

  if (!state.videoSource) {
    showWarning("Importez une image 2:1 avant de créer une vidéo.");
    return;
  }

  if (!HTMLCanvasElement.prototype.captureStream || !window.MediaRecorder) {
    showWarning("Votre navigateur ne permet pas l'enregistrement vidéo canvas.");
    return;
  }

  const mimeType = getRecorderMimeType();
  if (!mimeType) {
    showWarning("Aucun format vidéo compatible trouvé dans ce navigateur.");
    return;
  }

  state.recording = true;
  setCreatorBusy(true);
  showStatus(mode === "ad" ? "Création de la pub TikTok..." : "Création du storytelling...");

  const exportCanvas = document.createElement("canvas");
  exportCanvas.width = VIDEO_WIDTH;
  exportCanvas.height = VIDEO_HEIGHT;
  const context = exportCanvas.getContext("2d");
  const stream = exportCanvas.captureStream(VIDEO_FPS);
  const chunks = [];

  let recorder;
  try {
    recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 6500000,
    });
  } catch (error) {
    stream.getTracks().forEach((track) => track.stop());
    state.recording = false;
    setCreatorBusy(false);
    showWarning(`Impossible de démarrer l'export vidéo: ${error.message}`);
    return;
  }

  const stopped = new Promise((resolve) => {
    recorder.onstop = resolve;
  });

  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) {
      chunks.push(event.data);
    }
  };

  recorder.start();
  const startedAt = performance.now();

  await new Promise((resolve) => {
    function draw(now) {
      const elapsed = now - startedAt;
      const progress = clamp(elapsed / VIDEO_DURATION, 0, 1);
      drawSocialFrame(context, mode, progress, imagePrompt.value);
      videoProgress.value = Math.round(progress * 100);

      if (progress < 1) {
        requestAnimationFrame(draw);
      } else {
        recorder.requestData();
        recorder.stop();
        resolve();
      }
    }

    requestAnimationFrame(draw);
  });

  await stopped;
  stream.getTracks().forEach((track) => track.stop());

  const extension = mimeType.includes("mp4") ? "mp4" : "webm";
  const blob = new Blob(chunks, { type: mimeType });
  if (state.videoUrl) {
    URL.revokeObjectURL(state.videoUrl);
  }
  state.videoUrl = URL.createObjectURL(blob);
  videoDownload.href = state.videoUrl;
  videoDownload.download = `panorama-${mode}-tiktok.${extension}`;
  videoDownload.hidden = false;
  videoDownload.textContent = `Télécharger ${extension.toUpperCase()}`;

  state.recording = false;
  setCreatorBusy(false);
  showStatus("Vidéo prête.");
}

function drawSocialFrame(context, mode, progress, prompt) {
  const source = state.videoSource;
  const sourceWidth = state.videoWidth;
  const sourceHeight = state.videoHeight;
  const script = getVideoScript(mode, prompt);
  const segment = script.find((item) => progress >= item.start && progress <= item.end) ?? script[script.length - 1];
  const localProgress = clamp((progress - segment.start) / (segment.end - segment.start), 0, 1);
  const ease = easeInOut(localProgress);
  const camera = getVideoCamera(mode, progress, sourceWidth, sourceHeight);
  const centerX = camera.centerX;
  const cropHeight = sourceHeight;
  const cropWidth = camera.cropWidth;

  context.clearRect(0, 0, VIDEO_WIDTH, VIDEO_HEIGHT);
  drawWrappedPanoramaCrop(context, source, sourceWidth, sourceHeight, centerX, cropWidth, cropHeight);
  drawVideoGradient(context);
  drawCutEffect(context, camera, mode);
  drawScanline(context, progress);
  drawVideoCopy(context, segment, ease, mode, camera);
}

function getVideoCamera(mode, progress, sourceWidth, sourceHeight) {
  if (mode !== "story") {
    const drift = 0.58;
    const base = 0.08;
    const widePulse = 1 + Math.sin(progress * Math.PI * 2) * 0.035;
    return {
      centerX: sourceWidth * ((base + progress * drift) % 1),
      cropWidth: clamp(sourceHeight * (VIDEO_WIDTH / VIDEO_HEIGHT) * 1.08 * widePulse, sourceWidth * 0.18, sourceWidth * 0.86),
      cutFlash: 0,
      freeze: false,
      shot: 0,
    };
  }

  const shots = [
    { start: 0, end: 0.16, from: 0.08, to: 0.16, width: 1.35, freeze: 0.055 },
    { start: 0.16, end: 0.31, from: 0.52, to: 0.46, width: 0.86, freeze: 0.06 },
    { start: 0.31, end: 0.49, from: 0.26, to: 0.34, width: 1.05, freeze: 0.05 },
    { start: 0.49, end: 0.67, from: 0.72, to: 0.64, width: 0.78, freeze: 0.065 },
    { start: 0.67, end: 0.84, from: 0.42, to: 0.5, width: 0.72, freeze: 0.055 },
    { start: 0.84, end: 1, from: 0.92, to: 0.1, width: 1.18, freeze: 0.075 },
  ];
  const shotIndex = Math.max(0, shots.findIndex((item) => progress >= item.start && progress <= item.end));
  const shot = shots[shotIndex] ?? shots[shots.length - 1];
  const shotProgress = clamp((progress - shot.start) / (shot.end - shot.start), 0, 1);
  const isFreeze = shotProgress < shot.freeze || shotProgress > 0.82;
  const motionProgress = isFreeze && shotProgress < shot.freeze ? 0 : easeInOut(shotProgress);
  const startFlash = clamp(1 - shotProgress / 0.035, 0, 1);
  const centerRatio = lerpWrapped(shot.from, shot.to, motionProgress);
  const punchIn = 1 - Math.min(0.18, shotProgress * 0.2);
  const cropWidth = clamp(sourceHeight * (VIDEO_WIDTH / VIDEO_HEIGHT) * shot.width * punchIn, sourceWidth * 0.16, sourceWidth * 0.78);

  return {
    centerX: sourceWidth * centerRatio,
    cropWidth,
    cutFlash: startFlash,
    freeze: isFreeze,
    shot: shotIndex,
  };
}

function drawWrappedPanoramaCrop(context, source, sourceWidth, sourceHeight, centerX, cropWidth, cropHeight) {
  let sx = modulo(centerX - cropWidth / 2, sourceWidth);
  let remaining = cropWidth;
  let dx = 0;
  const sy = Math.max(0, (sourceHeight - cropHeight) / 2);

  while (remaining > 0.5) {
    const sw = Math.min(remaining, sourceWidth - sx);
    const dw = VIDEO_WIDTH * (sw / cropWidth);
    context.drawImage(source, sx, sy, sw, cropHeight, dx, 0, dw + 1, VIDEO_HEIGHT);
    remaining -= sw;
    dx += dw;
    sx = 0;
  }
}

function drawVideoGradient(context) {
  const top = context.createLinearGradient(0, 0, 0, VIDEO_HEIGHT * 0.42);
  top.addColorStop(0, "rgba(0, 0, 0, 0.72)");
  top.addColorStop(1, "rgba(0, 0, 0, 0)");
  context.fillStyle = top;
  context.fillRect(0, 0, VIDEO_WIDTH, VIDEO_HEIGHT * 0.42);

  const bottom = context.createLinearGradient(0, VIDEO_HEIGHT * 0.48, 0, VIDEO_HEIGHT);
  bottom.addColorStop(0, "rgba(0, 0, 0, 0)");
  bottom.addColorStop(1, "rgba(0, 0, 0, 0.82)");
  context.fillStyle = bottom;
  context.fillRect(0, VIDEO_HEIGHT * 0.48, VIDEO_WIDTH, VIDEO_HEIGHT * 0.52);
}

function drawScanline(context, progress) {
  const y = VIDEO_HEIGHT * (0.18 + 0.58 * easeInOut(progress));
  context.fillStyle = "rgba(110, 231, 183, 0.92)";
  context.fillRect(50, y, VIDEO_WIDTH - 100, 4);
}

function drawCutEffect(context, camera, mode) {
  if (mode !== "story") {
    return;
  }

  if (camera.cutFlash > 0) {
    context.fillStyle = `rgba(255, 255, 255, ${camera.cutFlash * 0.42})`;
    context.fillRect(0, 0, VIDEO_WIDTH, VIDEO_HEIGHT);
  }

  if (camera.freeze) {
    context.save();
    context.fillStyle = "rgba(255, 255, 255, 0.9)";
    context.font = "900 22px Inter, Arial, sans-serif";
    context.fillText("ARRET SUR IMAGE", 52, 92);
    context.fillStyle = "rgba(110, 231, 183, 0.92)";
    context.fillRect(52, 104, 190, 5);
    context.restore();
  }
}

function drawVideoCopy(context, segment, ease, mode, camera) {
  const pad = 52;
  const headlineY = mode === "ad" ? 146 : 164;
  const captionY = VIDEO_HEIGHT - 310;
  const offset = (1 - ease) * 18;

  context.save();
  context.globalAlpha = 0.94;
  context.fillStyle = "rgba(7, 20, 17, 0.78)";
  roundRect(context, pad - 12, headlineY - 72 + offset, VIDEO_WIDTH - pad * 2 + 24, 178, 18);
  context.fill();

  context.fillStyle = "#6ee7b7";
  context.font = "800 28px Inter, Arial, sans-serif";
  context.fillText(segment.kicker, pad, headlineY - 28 + offset);

  context.fillStyle = "#fffaf0";
  context.font = "900 54px Inter, Arial, sans-serif";
  drawWrappedText(context, segment.headline, pad, headlineY + 34 + offset, VIDEO_WIDTH - pad * 2, 60, 2);

  context.fillStyle = "rgba(0, 0, 0, 0.62)";
  roundRect(context, pad - 12, captionY - 46, VIDEO_WIDTH - pad * 2 + 24, 208, 18);
  context.fill();

  context.fillStyle = "#fffaf0";
  context.font = "800 36px Inter, Arial, sans-serif";
  drawWrappedText(context, segment.caption, pad, captionY + 2, VIDEO_WIDTH - pad * 2, 44, 3);

  context.fillStyle = "#6ee7b7";
  context.font = "900 30px Inter, Arial, sans-serif";
  context.fillText(segment.cta, pad, VIDEO_HEIGHT - 96);

  if (mode === "story") {
    context.fillStyle = "rgba(255, 255, 255, 0.82)";
    context.font = "800 20px Inter, Arial, sans-serif";
    context.fillText(`CUT ${camera.shot + 1}`, VIDEO_WIDTH - 128, 92);
  }

  context.restore();
}

function getVideoScript(mode, prompt) {
  const promptLine = cleanPrompt(prompt);

  if (mode === "ad") {
    return [
      {
        start: 0,
        end: 0.26,
        kicker: "STOP SCROLL",
        headline: "Une scene 360 qui accroche",
        caption: promptLine,
        cta: "Concept visuel - format TikTok",
      },
      {
        start: 0.26,
        end: 0.58,
        kicker: "PUB EXPRESS",
        headline: "Du prompt au contenu social",
        caption: "Un panorama, un mouvement camera, une accroche claire.",
        cta: "Pret pour Reels, Shorts et TikTok",
      },
      {
        start: 0.58,
        end: 1,
        kicker: "CALL TO ACTION",
        headline: "Transforme l'image en campagne",
        caption: "Ajoute ton produit, ton offre, puis publie en vertical.",
        cta: "Telecharge et poste",
      },
    ];
  }

  return [
    {
      start: 0,
      end: 0.16,
      kicker: "CUT 1 - HOOK",
      headline: "Attends... regarde ce detail",
      caption: promptLine,
      cta: "Ne scrolle pas",
    },
    {
      start: 0.16,
      end: 0.31,
      kicker: "CUT 2 - REVEAL",
      headline: "La scene devient bizarre",
      caption: "Un arret sur image force le regard sur l'indice principal.",
      cta: "Tu l'as vu ?",
    },
    {
      start: 0.31,
      end: 0.49,
      kicker: "CUT 3 - TENSION",
      headline: "Le decor raconte autre chose",
      caption: "Chaque cut change le point de vue pour garder la retention.",
      cta: "Regarde le fond",
    },
    {
      start: 0.49,
      end: 0.67,
      kicker: "CUT 4 - TWIST",
      headline: "Ce n'etait pas juste une image",
      caption: "Le prompt devient une mini histoire verticale.",
      cta: "Pause ici",
    },
    {
      start: 0.67,
      end: 0.84,
      kicker: "CUT 5 - PREUVE",
      headline: "Le plan 360 garde le secret",
      caption: "Le mouvement revele ce que le premier regard cache.",
      cta: "Encore un indice",
    },
    {
      start: 0.84,
      end: 1,
      kicker: "CUT 6 - COMMENT",
      headline: "Quelle est la vraie histoire ?",
      caption: "Une fin ouverte pousse les viewers a commenter.",
      cta: "Commente ta theorie",
    },
  ];
}

function buildViralStoryPrompt(currentPrompt) {
  const subject = cleanPrompt(currentPrompt);
  if (!subject || subject === "Image 360 importee dans le viewer.") {
    return VIRAL_STORY_PROMPT;
  }

  return `POV viral en panorama 360: ${subject}. Storytelling TikTok: accroche forte en 2 secondes, cuts rapides, arrets sur image sur les details importants, reveal progressif, tension visuelle, twist final, question ouverte pour pousser les commentaires. Style: immersif, rythme court, captions lisibles, contenu pret pour TikTok, Reels et Shorts.`;
}

function cleanPrompt(prompt) {
  const cleaned = prompt
    .replace(/\s+/g, " ")
    .replace(/\b2\s*:\s*1\b/gi, "")
    .trim();

  if (!cleaned) {
    return "Image 360 importee dans le viewer.";
  }

  return cleaned.length > 96 ? `${cleaned.slice(0, 93)}...` : cleaned;
}

function setCreatorBusy(isBusy) {
  viralPromptButton.disabled = isBusy;
  createAdButton.disabled = isBusy;
  createStoryButton.disabled = isBusy;
  videoProgress.hidden = !isBusy;
  if (isBusy) {
    videoProgress.value = 0;
    videoDownload.hidden = true;
  }
}

function getRecorderMimeType() {
  const options = [
    "video/mp4;codecs=h264",
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ];

  return options.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

function drawWrappedText(context, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = text.split(" ");
  let line = "";
  let lines = 0;

  for (const word of words) {
    const testLine = line ? `${line} ${word}` : word;
    if (context.measureText(testLine).width > maxWidth && line) {
      context.fillText(line, x, y);
      y += lineHeight;
      lines += 1;
      line = word;
      if (lines >= maxLines - 1) {
        break;
      }
    } else {
      line = testLine;
    }
  }

  if (line && lines < maxLines) {
    context.fillText(line, x, y);
  }
}

function roundRect(context, x, y, width, height, radius) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.lineTo(x + width - radius, y);
  context.quadraticCurveTo(x + width, y, x + width, y + radius);
  context.lineTo(x + width, y + height - radius);
  context.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  context.lineTo(x + radius, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - radius);
  context.lineTo(x, y + radius);
  context.quadraticCurveTo(x, y, x + radius, y);
  context.closePath();
}

function easeInOut(value) {
  return value < 0.5 ? 2 * value * value : 1 - Math.pow(-2 * value + 2, 2) / 2;
}

function lerpWrapped(from, to, progress) {
  let delta = to - from;
  if (Math.abs(delta) > 0.5) {
    delta += delta > 0 ? -1 : 1;
  }
  return modulo(from + delta * progress, 1);
}

function modulo(value, size) {
  return ((value % size) + size) % size;
}

function setZoom(value) {
  state.zoom = clamp(value, 0, 100);
  state.fov = zoomToFov(state.zoom);
  zoomInput.value = String(Math.round(state.zoom));
  zoomLabel.textContent = `Zoom ${zoomToScale(state.zoom).toFixed(1)}x`;
}

function zoomToFov(zoom) {
  const normalized = clamp(zoom, 0, 100) / 100;
  if (normalized < 0.35) {
    const amount = (0.35 - normalized) / 0.35;
    return BASE_FOV + (MAX_FOV - BASE_FOV) * amount;
  }

  const zoomIn = (normalized - 0.35) / 0.65;
  return BASE_FOV - (BASE_FOV - MIN_FOV) * zoomIn * zoomIn;
}

function zoomToScale(zoom) {
  const fov = zoomToFov(zoom);
  return Math.tan(degToRad(BASE_FOV) / 2) / Math.tan(degToRad(fov) / 2);
}

function render() {
  resizeCanvas();

  if (!state.dragging) {
    state.yaw -= state.velocityX;
    state.pitch = clamp(state.pitch - state.velocityY, -1.45, 1.45);
    state.velocityX *= 0.92;
    state.velocityY *= 0.92;
  }

  const aspect = canvas.width / canvas.height;
  const projection = perspective(degToRad(state.fov), aspect, 0.1, 200);
  const view = multiply(rotateX(state.pitch), rotateY(state.yaw));

  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(program);
  gl.uniformMatrix4fv(locations.projection, false, projection);
  gl.uniformMatrix4fv(locations.view, false, view);

  if (state.texture) {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, state.texture);
    gl.drawElements(gl.TRIANGLES, geometry.indices.length, gl.UNSIGNED_SHORT, 0);
  }

  requestAnimationFrame(render);
}

function resizeCanvas() {
  const width = Math.max(1, Math.floor(canvas.clientWidth * window.devicePixelRatio));
  const height = Math.max(1, Math.floor(canvas.clientHeight * window.devicePixelRatio));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
}

function createSphereGeometry(radius, widthSegments, heightSegments) {
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let y = 0; y <= heightSegments; y += 1) {
    const v = y / heightSegments;
    const phi = v * Math.PI;

    for (let x = 0; x <= widthSegments; x += 1) {
      const u = x / widthSegments;
      const theta = u * Math.PI * 2;
      const px = -radius * Math.sin(phi) * Math.sin(theta);
      const py = radius * Math.cos(phi);
      const pz = radius * Math.sin(phi) * Math.cos(theta);

      positions.push(px, py, pz);
      uvs.push(1 - u, v);
    }
  }

  for (let y = 0; y < heightSegments; y += 1) {
    for (let x = 0; x < widthSegments; x += 1) {
      const a = y * (widthSegments + 1) + x;
      const b = a + widthSegments + 1;
      const c = b + 1;
      const d = a + 1;

      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  return { positions, uvs, indices };
}

function createBuffer(type, data) {
  const buffer = gl.createBuffer();
  gl.bindBuffer(type, buffer);
  gl.bufferData(type, data, gl.STATIC_DRAW);
  return buffer;
}

function createProgram(vertexSource, fragmentSource) {
  const vertexShader = createShader(gl.VERTEX_SHADER, vertexSource);
  const fragmentShader = createShader(gl.FRAGMENT_SHADER, fragmentSource);
  const shaderProgram = gl.createProgram();
  gl.attachShader(shaderProgram, vertexShader);
  gl.attachShader(shaderProgram, fragmentShader);
  gl.linkProgram(shaderProgram);

  if (!gl.getProgramParameter(shaderProgram, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(shaderProgram));
  }

  return shaderProgram;
}

function createShader(type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);

  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader));
  }

  return shader;
}

function perspective(fov, aspect, near, far) {
  const f = 1 / Math.tan(fov / 2);
  const nf = 1 / (near - far);

  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, (2 * far * near) * nf, 0,
  ]);
}

function rotateX(angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);

  return new Float32Array([
    1, 0, 0, 0,
    0, c, s, 0,
    0, -s, c, 0,
    0, 0, 0, 1,
  ]);
}

function rotateY(angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);

  return new Float32Array([
    c, 0, -s, 0,
    0, 1, 0, 0,
    s, 0, c, 0,
    0, 0, 0, 1,
  ]);
}

function multiply(a, b) {
  const out = new Float32Array(16);
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      out[col * 4 + row] =
        a[0 * 4 + row] * b[col * 4 + 0] +
        a[1 * 4 + row] * b[col * 4 + 1] +
        a[2 * 4 + row] * b[col * 4 + 2] +
        a[3 * 4 + row] * b[col * 4 + 3];
    }
  }
  return out;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function degToRad(degrees) {
  return degrees * Math.PI / 180;
}
