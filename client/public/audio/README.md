# BIM Audio Files

This folder contains the audio pronunciations for BIM (Bahasa Isyarat Malaysia) sign language gestures.

⚠️ **Note**: The app currently uses Malaysian Malay text-to-speech (TTS) as a fallback. To use authentic BIM pronunciations, please add custom audio files for the new gesture set.

## Required Audio Files for New Model

Place the following MP3 audio files in this directory to enable custom pronunciations:

1. **tolong.mp3** - "Tolong(lah)" - Please Help pronunciation (required for custom audio)
   
2. **bantu.mp3** - "Tolong(bantu)" - Help/Assist pronunciation (required for custom audio)
   
3. **keluarga.mp3** - "Keluarga" - Family pronunciation (required for custom audio)
   
4. **sakit.mp3** - "Sakit" - Sick/Pain pronunciation (required for custom audio)

If these files are not present, the app will automatically use Malaysian Malay (ms-MY) text-to-speech.

## How to Extract Audio from YouTube Videos

### Method 1: Online Tools
1. Use a YouTube to MP3 converter (e.g., ytmp3.cc, y2mate.com)
2. Paste the YouTube URL
3. Download as MP3
4. Rename the file according to the list above
5. Place it in this folder

### Method 2: Command Line (if you have yt-dlp)
```bash
yt-dlp -x --audio-format mp3 -o "tolong.mp3" "YOUR_VIDEO_URL_HERE"
yt-dlp -x --audio-format mp3 -o "bantu.mp3" "YOUR_VIDEO_URL_HERE"
yt-dlp -x --audio-format mp3 -o "keluarga.mp3" "YOUR_VIDEO_URL_HERE"
yt-dlp -x --audio-format mp3 -o "sakit.mp3" "YOUR_VIDEO_URL_HERE"
```
Replace `YOUR_VIDEO_URL_HERE` with the URL of your BIM demonstration video for each gesture.

## Fallback Behavior

If audio files are not present, the app will automatically use Malaysian Malay text-to-speech as a fallback.
