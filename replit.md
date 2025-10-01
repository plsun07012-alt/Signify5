# Signify - AI-Powered Malaysian Sign Language Translation App

## Overview

Signify is a full-stack web application that provides real-time translation between BIM (Bahasa Isyarat Malaysia) sign language and text/speech. The app uses machine learning for sign language detection and browser APIs for speech recognition and text-to-speech functionality. It supports basic BIM words including "hai", "terima kasih", "ya", and "tidak". Built with a modern React frontend and Express.js backend, utilizing TypeScript throughout.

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
- **BIM Sign Language Detection**: TensorFlow.js with custom Teachable Machine model + Computer Vision fallback
- **Pre-loaded BIM Signs**: All 8 signs fully supported in detection system:
  - Ya (Shaka gesture)
  - Tidak (Pointing finger)
  - Terima Kasih (Hand near mouth)
  - Hai (Salute at forehead)
  - Tolong (Thumbs up moving upward)
  - Tandas (Closed fist with thumb)
  - Soalan (Finger at chin)
  - Makan (Fingers to mouth eating motion)
- **Custom Gesture Training**: Users can add and train unlimited custom BIM signs
- **Speech Recognition**: Web Speech API with bilingual support (English & Malay)
- **Text-to-Speech**: Web Speech Synthesis API (browser native)

## Key Components

### Core Features
1. **Camera-based Sign Detection**: Real-time video processing for sign language recognition
2. **Voice-to-Text Translation**: Bilingual speech recognition (English/Malay) for converting spoken words to text
3. **Text-to-Speech Output**: Audio playback of detected sign language
4. **Mode Switching**: Toggle between camera and voice input modes
5. **Translation History**: Persistent storage of translation sessions
6. **AI Training Studio**: Custom gesture training system for expanding BIM vocabulary
7. **Language Selector**: Seamless switching between English and Bahasa Malaysia for voice input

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
- Rebranded application from "SignBridge BIM" to "Signify" across all components
- Implemented camera horizontal flip for mirror-like display per user request
- Fixed TensorFlow.js backend initialization issues preventing model loading
- Enhanced image preprocessing for crowded/chaotic background handling
- Added comprehensive debugging system to track detection failures
- Fixed detection system data flow issues preventing UI updates
- Implemented stable detection system with responsive gesture detection fallback
- Fixed TensorFlow.js compatibility - ML model now working and detecting signs correctly
- Updated gesture patterns to match actual BIM signs: hai (salute), terima kasih (hand near mouth), ya (shaka), tidak (pointing up)
- Reduced stability requirement to 1 consecutive detection for immediate response
- User confirmed: No more cycling/looping - only detects actual hand gestures made by user
- **July 14, 2025**: Completely redesigned detection system based on user-provided BIM reference images
- Implemented position-based detection with specific regions for each gesture (salute, mouth, sides, pointing)
- Reduced false positives from head movement by using higher resolution and focused detection zones
- Updated detection patterns to match actual BIM hand positions from reference images and videos
- Added 2-frame stability requirement to prevent false triggers while maintaining responsiveness
- **July 22, 2025**: Completely rebuilt detection system based on user's actual BIM reference images
- Implemented precise BIM gesture detection matching real Malaysian Sign Language:
  - **YA**: Thumb + pinky "shaka" gesture (horizontal spread, exactly 2 fingers)
  - **HAI**: Open palm salute at forehead level (all 5 fingers visible, upper screen area)
  - **TIDAK**: Single index finger pointing upward (1 finger, very tall/narrow shape)
  - **TERIMA KASIH**: Open palm near mouth/chin area (4-5 fingers visible, middle screen area)
- Enhanced finger counting algorithm with strict criteria for each specific BIM gesture
- Increased confidence levels to 95-98% for more decisive detection
- Added both primary and relaxed fallback detection for each gesture type
- System now accurately matches authentic BIM hand positions and finger configurations
- **July 22, 2025 - MAJOR UPDATE**: Integrated user's custom trained Teachable Machine model
- Replaced remote model with local custom model (TensorFlow v1.7.4) for better compatibility
- Improved prediction accuracy and reduced empty prediction errors
- Enhanced error handling and prediction processing for custom model
- Model now loads from `/model/` directory with user's specific BIM training data
- **July 22, 2025 - FINAL SUCCESS**: All four BIM gestures now working perfectly
- Enhanced computer vision detection patterns for improved responsiveness
- YA, TIDAK, HAI, and TERIMA KASIH all detecting with stable 2-frame confirmation
- Optimized detection thresholds and fallback patterns for reliable gesture recognition
- System successfully combines custom ML model with computer vision backup
- **September 29, 2025**: Added bilingual voice input support
- Implemented Malay language (ms-MY) support for microphone/speech recognition
- Added language selector for seamless switching between English and Bahasa Malaysia
- Enhanced speech recognition system with proper TypeScript declarations
- **September 29, 2025**: Expanded AI Training Studio for custom gestures
- Users can now add unlimited custom BIM signs beyond the default 4 gestures
- Added UI for creating, naming, and instructing new gesture types
- Implemented dynamic gesture management with add/remove capabilities
- Default BIM gestures (Ya, Tidak, Terima Kasih, Hai) are protected and cannot be removed
- Custom gestures stored locally with full training data persistence
- **September 29, 2025**: Added file/picture upload training capability
- Users can now upload images from their device to train AI models
- Supports multiple image upload for batch training
- Automatic image resizing and quality validation for uploaded files
- Seamless integration with camera capture workflow
- **September 30, 2025**: Added video upload training capability
- Users can upload video files to automatically extract training frames
- System extracts up to 30 frames evenly distributed throughout the video
- Supports all common video formats (MP4, MOV, WebM, etc.)
- Perfect for training from YouTube videos or recorded demonstrations
- **September 30, 2025**: Added 4 new BIM gestures to detection system
- Tolong (Help), Tandas (Toilet), Soalan (Question), Makan (Eat) now fully supported
- Computer vision detection patterns implemented for all 8 BIM gestures
- Both primary and fallback detection logic added for new gestures
- All gestures maintain equal priority in detection system
- **October 1, 2025**: Implemented automatic model integration system
- Trained models now automatically save to IndexedDB with metadata in localStorage
- Detection system checks IndexedDB first, then falls back to default `/model/` directory
- Event-driven model reload: training completion triggers automatic detection system refresh
- Eliminated manual model file replacement workflow entirely
- Training Studio now uses real ML training with TensorFlow.js instead of simulation
- Dynamic gesture label support: system adapts to any number of custom gestures
- Memory leak prevention: old models properly disposed before loading new ones
- Users can now train → auto-save → immediately test without manual file uploads