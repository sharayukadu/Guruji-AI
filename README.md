# Guruji AI

**Learn. Ask. Understand.**

### A Personal AI Learning Companion for School Students

Guruji AI is an AI-powered educational platform designed to help school students understand concepts, resolve doubts, organize study materials, and practice what they learn — all in one personalized learning environment.

Built for students from **Classes 1–12**, Guruji AI aims to go beyond the capabilities of a general-purpose chatbot by connecting AI assistance with a student's academic profile, syllabus, subjects, and saved study materials.

Our vision is to make learning more accessible, organized, and personalized — whether a student is studying at home or revising concepts outside the classroom.

---

## The Vision & Purpose

Students often need help beyond classroom hours. They may struggle to understand a concept, find relevant explanations, organize study resources, or practice a topic independently.

At the same time, their learning materials are often scattered across textbooks, PDFs, notes, and different platforms. General-purpose AI tools can answer questions, but they may not consistently understand a student's academic level or learning context.

**Guruji AI aims to bridge this gap.**

We are building a dedicated learning companion where students can:

- Maintain a personal library of study materials.
- Organize resources by class, subject, chapter, and topic.
- Ask questions and receive explanations in their preferred language.
- Get academic assistance that prioritizes their saved learning material and syllabus context.
- Generate learning notes, explanations, practice questions, and quizzes.
- Revisit their resources and continue learning without repeatedly uploading the same documents.

The goal is not simply to give students answers. It is to help them understand concepts, learn independently, and build confidence through consistent practice.

## What Makes Guruji AI Different?

**Study Material + Organized Learning + Contextual AI**

Guruji AI brings three important elements of learning together:

| Focus              | What it means                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------ |
| Study Material     | A persistent personal library for academic resources                                       |
| Organized Learning | Materials structured around class, subject, chapter, and topic                             |
| Contextual AI      | AI assistance designed around the student's academic profile and relevant learning content |

Instead of treating every question as an isolated prompt, Guruji AI aims to make academic assistance more relevant to what a student is actually studying.

---

## Core Features

### 1. Personalized Learning Profiles

Separate account experiences for:

- **Students:** Academic profile, board, class, medium, and learning preferences.
- **Teachers:** Dedicated teacher profile and role-based access.
- **Parents:** Dedicated parent profile and access.

### 2. Ask Guruji — AI Learning Assistant

- Conversational academic doubt-solving.
- Clear, student-friendly explanations.
- Follow-up questions and conversation history.
- Rename and delete previous chats.
- Text and voice-based interaction.
- Multilingual assistance in English, Hindi, and Marathi.

### 3. My Study Material — Personal Learning Library

A dedicated space to save and manage study resources instead of uploading the same documents repeatedly.

- Add study content and supported text-based PDFs.
- Extract and store readable PDF text.
- Organize materials by academic context.
- Search, filter, open, edit, and delete saved resources.
- Retrieve relevant content for contextual question answering.
- Maintain separate personal libraries for users.

### 4. Contextual AI Assistance

Guruji AI aims to prioritize the student's academic context, including:

- Class and education board.
- Subject and topic.
- Relevant saved study material.
- Available syllabus context.

Local retrieval helps identify relevant content from saved resources to support more grounded responses.

### 5. Practice & Quiz

A shared learning workflow that helps students reinforce what they learn through:

- Subject and topic selection.
- Difficulty levels.
- Configurable question quantity.
- Practice activities and quizzes.
- Self-assessment.

### 6. Voice-Based Learning

A more natural way to interact with the learning assistant through speech input and spoken responses, with support for English, Hindi, and Marathi.

### 7. Chat & Learning History

Students can revisit previous conversations, manage chat titles, and delete conversations when they are no longer needed.

---

## Application Preview

Screenshots of the application will be added here as the interface evolves.

| Dashboard | Ask Guruji |
| --------- | ---------- |
|           |            |

| My Study Material | Practice & Quiz |
| ----------------- | --------------- |
|                   |                 |

---

## Technology Stack

| Component         | Technologies                                      |
| ----------------- | ------------------------------------------------- |
| Frontend          | React, TypeScript, Vite                           |
| Backend           | Python, FastAPI                                   |
| Database          | PostgreSQL                                        |
| AI Integration    | Google Gemini, OpenAI provider support            |
| PDF Processing    | pypdf                                             |
| Local Retrieval   | Text-based retrieval and relevance matching       |
| API Communication | REST, streaming and voice communication protocols |
| Testing           | Pytest and frontend testing tools                 |

### Architecture Overview

```text
       STUDENTS  |  TEACHERS  |  PARENTS
                      |
                      v
              REACT + TYPESCRIPT
                   FRONTEND
                      |
                      v
                FASTAPI BACKEND
                      |
          +-----------+-----------+
          |           |           |
          v           v           v
      PostgreSQL   AI Providers  Study Material
       Database    Gemini /      Processing
                   OpenAI           |
                                   v
                             Text Extraction
                                   |
                                   v
                             Local Retrieval
          |           |           |
          +-----------+-----------+
                      |
                      v
             PERSONALIZED LEARNING
```

The modular architecture separates the user interface, backend services, database, AI integration, and study material processing.

---

## Privacy & Data Management

Guruji AI is designed with privacy and user-specific data separation in mind.

- User authentication and role-based access.
- Separate user accounts and personal study libraries.
- Protected access to conversations and learning resources.
- Persistent database storage.
- Disclosure of external AI-provider usage where applicable.

The current project is a local prototype. Additional security, privacy, and infrastructure reviews will be necessary before production deployment.

---

## Current Status & Limitations

Guruji AI is currently being developed and tested as a functional local prototype.

The current implementation includes:

- React and TypeScript frontend.
- FastAPI backend with PostgreSQL integration.
- Role-oriented account workflows.
- AI provider integration.
- Ask Guruji chat and conversation management.
- Persistent Study Material library.
- Text-based PDF extraction and local content retrieval.
- Practice and Quiz workflows.
- Voice interaction capabilities.

**Current limitations:**

- Scanned PDF OCR is not yet implemented.
- Advanced semantic retrieval and document intelligence are future enhancements.
- AI-generated answers may require verification against prescribed academic resources.
- The application is not yet a production-deployed service.

---

## Future Enhancements

Our roadmap focuses on making Guruji AI a more capable and personalized learning environment.

- **Document Intelligence:** OCR for scanned PDFs, image-based uploads, handwritten content, diagrams, and improved document extraction.
- **Advanced AI & Retrieval:** More advanced semantic search, RAG pipelines, syllabus-aware answers, and source references.
- **Personalized Learning:** Progress tracking, topic-wise performance insights, revision recommendations, and adaptive practice.
- **Teacher & Parent Experiences:** Expanded role-specific tools and meaningful learning insights.
- **Platform Improvements:** Accessibility, performance, security, and improved voice interactions.

These enhancements represent future development directions and are not all part of the current implementation.

---

## Getting Started

Guruji AI is intended to run locally for development, testing, and demonstration.

### Prerequisites

- Python 3.12+
- Node.js and npm
- PostgreSQL
- Git

### Clone the Repository

```bash
git clone https://github.com/YOUR_USERNAME/Guruji-AI.git
cd Guruji-AI
```

### Backend

```bash
cd backend
python -m venv .venv
```

Activate the environment on Windows PowerShell:

```powershell
.venv\Scripts\Activate.ps1
```

Install dependencies and configure the environment:

```bash
pip install -r requirements.txt
```

Configure the database and environment variables, then apply migrations as described in `backend/README.md`.

Start the API:

```bash
uvicorn app.main:app --reload
```

API documentation: `http://127.0.0.1:8000/docs`

### Frontend

Open a separate terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the local URL provided by Vite, typically `http://localhost:5173`.

For detailed setup instructions, refer to:

- [Backend Documentation](backend/README.md)
- [Frontend Documentation](frontend/README.md)

**Configuration:** Keep API keys, database passwords, and `.env` files private. An AI provider API key may be required for live AI-generated responses. Local study material storage, text extraction, and retrieval do not themselves require an external AI API.

---

## Project Information

- **Project:** Guruji AI
- **Category:** Artificial Intelligence | Education Technology
- **Target Audience:** School Students (Classes 1–12), Teachers, and Parents
- **Development:** Local Prototype
- **Developed by:** Sharayu Kadu

---

*Guruji AI — Making learning more organized, accessible, and personalized.*
