# Signify - AI-Powered Malaysian Sign Language Translation App

## Overview

Signify is a full-stack web application that provides real-time translation between BIM (Bahasa Isyarat Malaysia) sign language and text/speech. The app uses machine learning for sign language detection and browser APIs for speech recognition and text-to-speech functionality. It supports basic BIM words including "tolong", "bantu", "keluarga", and "sakit". Built with a modern React frontend and Express.js backend, utilizing TypeScript throughout.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React 18 with TypeScript
- **Styling**: Tailwind CSS with shadcn/ui component library
- **State Management**: TanStack Query for server state, React hooks for local state
- **Routing**: Wouter for lightweight client-side routing
- **Build Tool**: Vite for fast development and optimized builds

### Backend Architecture
- **Framework**: Express.js with TypeScript
- **Database**: PostgreSQL with Drizzle ORM
- **Database Provider**: Neon Database (serverless PostgreSQL)
- **Session Management**: Connect-pg-simple for PostgreSQL session storage
- **Development**: Hot reload with Vite integration

### AI/ML Integration
- **BIM Sign Language Detection**: TensorFlow.js with custom Teachable Machine model for Malaysian sign language
- **Supported BIM Words**: "tolong", "bantu", "keluarga", "sakit"
- **Speech Recognition**: Web Speech API (browser native)
- **Text-to-Speech**: Web Speech Synthesis API (browser native)

### BIM Gesture Reference Videos
Official demonstration videos for each supported BIM gesture:
- **Tolong** (Help): https://youtu.be/zNepdgOs_Mg
- **Bantu** (Assist): https://youtu.be/NV1FIqb3k-0
- **Keluarga** (Family): https://youtu.be/p32Gtmyz2Fs
- **Sakit** (Sick): https://youtu.be/79BukMngSK4

## Key Components

### Core Features
1. **Camera-based Sign Detection**: Real-time video processing for sign language recognition
2. **Voice-to-Text Translation**: Speech recognition for converting spoken words to text
3. **Text-to-Speech Output**: Audio playback of detected sign language
4. **Mode Switching**: Toggle between camera and voice input modes
5. **Translation History**: Persistent storage of translation sessions

### Frontend Components
- **CameraView**: Handles video capture and displays camera feed
- **VoiceInput**: Manages speech recognition and audio input
- **TranslationDisplay**: Shows current and historical translations
- **ModeToggle**: Switches between camera and voice modes
- **InstructionsModal**: User onboarding and help system

### Custom Hooks
- **useCamera**: Camera access and video stream management
- **useSignDetection**: AI model integration for sign language detection
- **useSpeechRecognition**: Browser speech recognition API wrapper
- **useTextToSpeech**: Text-to-speech functionality
- **useToast**: Notification system for user feedback

## Data Flow

1. **Sign Language Detection**:
   - User enables camera → Video stream captured → TensorFlow.js model processes frames → Predictions displayed → Text-to-speech converts to audio

2. **Speech Recognition**:
   - User activates microphone → Browser API captures audio → Speech converted to text → Text displayed for deaf/hard-of-hearing users

3. **Data Persistence**:
   - Translations stored in PostgreSQL → Historical data retrieved via Drizzle ORM → Display in translation history component

## External Dependencies

### AI/ML Services
- **TensorFlow.js**: Client-side machine learning inference
- **Teachable Machine**: Custom BIM (Bahasa Isyarat Malaysia) sign language detection model
- **Browser APIs**: Speech Recognition and Speech Synthesis (no external API keys required)

### Database and Infrastructure
- **Neon Database**: Serverless PostgreSQL hosting
- **Drizzle ORM**: Type-safe database access
- **Connect-pg-simple**: Session storage in PostgreSQL

### UI and Development
- **shadcn/ui**: Pre-built accessible React components
- **Radix UI**: Unstyled, accessible component primitives
- **Tailwind CSS**: Utility-first CSS framework
- **Lucide React**: Icon library

## Deployment Strategy

### Build Process
- **Frontend**: Vite builds optimized React bundle to `dist/public`
- **Backend**: esbuild compiles TypeScript server code to `dist/index.js`
- **Database**: Drizzle migrations applied via `db:push` command

### Environment Configuration
- **Development**: 
  - Frontend served by Vite dev server with HMR
  - Backend runs with tsx for TypeScript execution
  - Database migrations auto-applied
- **Production**:
  - Static files served by Express
  - Compiled JavaScript execution
  - Environment variables for database connection

### Database Schema
- **Translations table**: Stores translation history with type (sign-to-text/speech-to-text), original text, translated text, confidence scores, and timestamps
- **Sessions**: Managed by connect-pg-simple for user session persistence

### Security Considerations
- Client-side AI processing (no data sent to external ML APIs)
- HTTPS required for camera and microphone access
- Environment variables for sensitive database credentials
- CORS and session security configured

The application is designed to be privacy-first, with all AI processing happening locally in the browser to protect user data and ensure real-time performance.

## Recent Changes
- **October 9, 2025 - GESTURE SET UPDATE**: Completely replaced old BIM gesture set with new gestures
- Replaced dual-model architecture with single-model system using new Teachable Machine URL
- Implemented automatic localStorage cleanup on app startup to remove old training data
- Deleted old model2 directory and removed all legacy model files
- **New Gesture Set**: Changed from 8 gestures (Minum, Rumah, Sekolah, Tandas, Maaf, Sedih, Rakan, Sakit Perut) to 4 new gestures:
  - **TOLONG** (Help): Help gesture with hands
  - **BANTU** (Assist): Assist/support gesture
  - **KELUARGA** (Family): Family gesture
  - **SAKIT** (Sick): Sick/pain gesture
- Updated all gesture references across 7 files with consistent label mappings (Tolong=0, Bantu=1, Keluarga=2, Sakit=3)
- Model URL: https://teachablemachine.withgoogle.com/models/p2nRUBxGj/
- Training data from old gestures automatically cleared on first app load
- All UI components, instructions, and TTS updated to reflect new gesture set
- Computer vision fallback patterns reconfigured for new gesture types