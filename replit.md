# Signify - AI-Powered Malaysian Sign Language Translation App

## Overview

Signify is a full-stack web application that provides real-time translation between BIM (Bahasa Isyarat Malaysia) sign language and text/speech. The app uses machine learning for sign language detection and browser APIs for speech recognition and text-to-speech functionality. It supports basic BIM words including "makan", "cinta", "sakit kepala", and "kerja". Built with a modern React frontend and Express.js backend, utilizing TypeScript throughout.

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
- **Supported BIM Words**: "makan" (eat), "cinta" (love), "sakit kepala" (headache), "kerja" (work)
- **Speech Recognition**: Web Speech API (browser native)
- **Text-to-Speech**: Custom BIM audio files extracted from official videos, with ms-MY TTS fallback

### BIM Audio System
- **Custom Audio Files**: Authentic pronunciation from official BIM demonstration videos
  - Audio files stored in `client/public/audio/` (makan.mp3, cinta.mp3, sakit-kepala.mp3, kerja.mp3)
  - Automatic fallback to Malaysian Malay TTS if audio files unavailable
- **Reference Videos**: 
  - **Makan** (Eat): https://youtu.be/TjRPpGqBfDM
  - **Cinta** (Love): https://youtu.be/6-uLC9vG8EA
  - **Sakit Kepala** (Headache): https://youtu.be/rVxNK6IEoQM
  - **Kerja** (Work): https://youtu.be/Muceon7TKGQ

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
- **October 9, 2025 - LATEST GESTURE SET UPDATE**: Updated to user's custom-trained model with new gesture set
- **New Gesture Set**: 4 custom gestures trained by user:
  - **MAKAN** (Eat): Hand gesture indicating eating or food
  - **CINTA** (Love): Hand gesture expressing love or affection
  - **SAKIT KEPALA** (Headache): Hand gesture showing headache or head pain
  - **KERJA** (Work): Hand gesture representing work or working
- Updated all gesture references across application components with new label mappings (Makan=0, Cinta=1, Sakit Kepala=2, Kerja=3)
- Model URL: https://teachablemachine.withgoogle.com/models/fkHbg8MOl/
- Training data from old gestures automatically cleared on app load
- All UI components, instructions, and TTS updated to reflect new gesture set
- Enhanced debugging with detailed tensor shape and prediction logging