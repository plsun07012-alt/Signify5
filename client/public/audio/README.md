# BIM Audio Files

This folder contains the audio pronunciations for BIM (Bahasa Isyarat Malaysia) sign language gestures.

## Required Audio Files

Place the following MP3 audio files in this directory:

1. **makan.mp3** - "Eat" pronunciation
   - Source: https://youtu.be/TjRPpGqBfDM
   
2. **cinta.mp3** - "Love" pronunciation
   - Source: https://youtu.be/6-uLC9vG8EA
   
3. **sakit-kepala.mp3** - "Headache" pronunciation
   - Source: https://youtu.be/rVxNK6IEoQM
   
4. **kerja.mp3** - "Work" pronunciation
   - Source: https://youtu.be/Muceon7TKGQ

## How to Extract Audio from YouTube Videos

### Method 1: Online Tools
1. Use a YouTube to MP3 converter (e.g., ytmp3.cc, y2mate.com)
2. Paste the YouTube URL
3. Download as MP3
4. Rename the file according to the list above
5. Place it in this folder

### Method 2: Command Line (if you have yt-dlp)
```bash
yt-dlp -x --audio-format mp3 -o "makan.mp3" "https://youtu.be/TjRPpGqBfDM"
yt-dlp -x --audio-format mp3 -o "cinta.mp3" "https://youtu.be/6-uLC9vG8EA"
yt-dlp -x --audio-format mp3 -o "sakit-kepala.mp3" "https://youtu.be/rVxNK6IEoQM"
yt-dlp -x --audio-format mp3 -o "kerja.mp3" "https://youtu.be/Muceon7TKGQ"
```

## Fallback Behavior

If audio files are not present, the app will automatically use Malaysian Malay text-to-speech as a fallback.
