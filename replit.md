# Signify - AI-Powered Malaysian Sign Language Translation App

## Overview

Signify is a full-stack web application that provides real-time translation between BIM (Bahasa Isyarat Malaysia) sign language and text/speech. The app uses machine learning for sign language detection and browser APIs for speech recognition and text-to-speech functionality. It supports basic BIM words including "Projek", "Kerjasama", "Buka", "Tutup", and "Bincang". Built with a modern React frontend and Express.js backend, utilizing TypeScript throughout.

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
- **BIM Sign Language Detection**: TensorFlow.js with locally trained Teachable Machine model for Malaysian sign language
- **Model Location**: Local model files stored in `client/public/model/` (model.json, metadata.json, weights.bin)
- **Model Source**: Exported from Google Teachable Machine (https://teachablemachine.withgoogle.com/models/Mc3TZLq2R/)
- **Supported BIM Words**: "Projek" (project), "Kerjasama" (cooperation), "Buka" (open), "Tutup" (close), "Bincang" (discuss)
- **Speech Recognition**: Web Speech API (browser native)
- **Text-to-Speech**: Custom BIM audio files with ms-MY TTS fallback

### BIM Audio System
- **Custom Audio Files**: Authentic pronunciation files for all gestures
  - Audio files stored in `client/public/audio/` (projek.ogg, kerjasama.ogg, buka.mp3, tutup.mp3, bincang.mp3)
  - Supports both MP3 and OGG audio formats
  - Automatic fallback to Malaysian Malay TTS if audio files are unavailable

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
- **October 27, 2025 - LOCAL TEACHABLE MACHINE MODEL**: Migrated to locally hosted Teachable Machine model
- **New Gesture Set**: 5 custom gestures:
  - **PROJEK** (Project): Hand gesture for project
  - **KERJASAMA** (Cooperation): Hand gesture for cooperation or working together
  - **BUKA** (Open): Hand gesture for opening
  - **TUTUP** (Close): Hand gesture for closing
  - **BINCANG** (Discuss): Hand gesture for discussing or talking
- Model files (model.json, metadata.json, weights.bin) stored locally in `client/public/model/`
- Model originally trained using Google Teachable Machine (https://teachablemachine.withgoogle.com/models/Mc3TZLq2R/)
- Updated all gesture references across application components with new label mappings
- Training data from old gestures automatically cleared on app load
- All UI components, instructions, and TTS updated to reflect new gesture set
- All BIM audio files installed with authentic pronunciations (projek.ogg, kerjasama.ogg, buka.mp3, tutup.mp3, bincang.mp3/ogg)