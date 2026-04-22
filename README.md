# Local Panorama Viewer

A dependency-free WebGL panorama viewer for 2:1 equirectangular images.

## Open

Use the local server currently running at:

```text
http://127.0.0.1:4173/
```

You can also run it again later from this folder:

```powershell
python -m http.server 4173 --bind 127.0.0.1
```

## Controls

- Drag to look around.
- Scroll or use the slider to zoom.
- Use the plus button, the import panel, or drag and drop an image to open another panorama.
- Use the reset and fullscreen buttons for view control.
- Use Video to create a vertical social video from the current panorama.

## Imports

The viewer accepts browser-decodable 2:1 images: PNG, JPEG, WebP, GIF, AVIF, BMP, and SVG. Very large panoramas are downscaled to the browser's WebGL texture limit while preserving 2:1.

## Video Creator

The Video panel exports a 9:16 TikTok/Reels-style clip from the current panorama. Pub TikTok creates an ad-style cut, and Storytelling creates a narrative cut. The browser downloads WebM or MP4 depending on local MediaRecorder support.

Prompt viral fills the prompt field with a retention-focused storytelling prompt. Storytelling uses 6 cuts with short freeze frames, reveal beats, and a final comment CTA.

## Generated Prompt

```text
make a 360 equirectangular photo of the Elon Musk, Emmanuel Macron and Waldemar Kita in PSG Parc des Princes stadium, 2:1
```

The project copy of the generated panorama is:

```text
assets/gpt-image-2-panorama.png
```
