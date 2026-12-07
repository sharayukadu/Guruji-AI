# Guruji AI

**Learn. Ask. Understand.**

### A Personalized Learning Platform for Students, Teachers & Parents

Every learner deserves the freedom to ask questions, explore ideas, and learn at their own pace.

Guruji AI brings academic assistance, organized study resources, interactive practice, and personalized AI conversations together in one place — supporting students, teachers, and parents throughout the learning journey.

## The Vision & Purpose

Learning is more than finding answers. It's about understanding concepts, building confidence, and having the freedom to ask without hesitation.

Guruji AI aims to make that journey simpler through accessible academic support, meaningful learning conversations, and organized study resources.

**Because every question deserves an opportunity to become understanding.**

## What Makes Guruji AI Different?

**Study Material + Organized Learning + Contextual AI**

Guruji AI brings three important elements together:

| Focus | The Experience |
|---|---|
| Study Material | A personal space to organize and revisit learning resources |
| Organized Learning | Academic content structured around a learner's context |
| Contextual AI | Assistance that connects questions with relevant learning material |

Instead of treating every question as an isolated prompt, Guruji AI aims to make learning conversations more meaningful by connecting them with the learner's academic context and available study resources.

---

## Core Features

### 1. Role-Based Profiles

Separate account experiences for:

- **Students:** Academic profile, board, class, medium, and learning preferences.
- **Teachers:** Dedicated teacher profile and role-based access.
- **Parents:** Dedicated parent profile and role-based access.

### 2. Ask Guruji — AI Learning Assistant

A space where learners can ask questions freely, explore concepts, and continue conversations without hesitation.

- Conversational academic doubt-solving.
- Clear, student-friendly explanations.
- Follow-up questions and conversation history.
- Rename and delete previous chats.
- Text and voice-based interaction.
- Multilingual assistance in English, Hindi, and Marathi.

### 3. My Study Material — Personal Learning Library

A learner's study resources should be easy to find, organize, and revisit.

- Add study content and supported text-based PDFs.
- Extract and store readable PDF text.
- Organize materials by academic context.
- Search, filter, open, edit, and delete saved resources.
- Retrieve relevant content for contextual question answering.
- Maintain separate personal libraries for users.

### 4. Contextual AI Assistance

Learning becomes more meaningful when explanations connect with what a learner is studying.

Guruji AI uses available academic context, such as class, education board, subject, topic, and relevant saved study material, to support more relevant academic conversations.

Local text retrieval identifies relevant content from saved resources to help provide contextual responses.

### 5. Practice & Quiz

Understanding a concept is only the beginning. Practice helps learners build confidence.

- Subject and topic selection.
- Difficulty levels.
- Configurable question quantity.
- Practice activities and quizzes.
- Self-assessment.

### 6. Multilingual Voice Interaction

Sometimes speaking a question feels easier than typing it.

Guruji AI supports voice interaction with spoken responses, making academic assistance more accessible through English, Hindi, and Marathi.

### 7. Chat & Learning History

Learning conversations can be revisited whenever needed. Users can manage previous chats, rename them, and delete conversations when they are no longer useful.

---

## How Guruji AI Works

Imagine a student studying a chapter at home.

They save the relevant study material in My Study Material, open Ask Guruji, and ask a question about a concept they find difficult.

Guruji AI can retrieve relevant text from the saved resource and use that context to help generate an explanation.

The student can then ask follow-up questions, explore the topic further, and use Practice & Quiz to reinforce their understanding.

**One connected learning experience — from studying and asking to understanding and practising.**

---

## Application Screenshots

### Student Profile

![Student Profile](docs/images/student-profile.png)

### Ask Guruji

![Ask Guruji](docs/images/ask-guruji.png)

### My Study Material

![My Study Material](docs/images/study-material.png)

### Practice & Quiz

![Practice and Quiz](docs/images/practice-quiz.png)

---

## Technology Stack

| Component | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite |
| Backend | Python, FastAPI |
| Database | PostgreSQL |
| AI Integration | Google Gemini, OpenAI provider support |
| PDF Processing | pypdf |
| Local Retrieval | Text-based retrieval and relevance matching |
| API Communication | REST, streaming and voice communication protocols |
| Testing | Pytest and frontend testing tools |

## Architecture Overview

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
      PostgreSQL  AI Providers  Study Material
       Database   Gemini /       Processing
                  OpenAI             |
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

The modular architecture connects the user interface, backend services, database, AI integration, and study material processing into one learning platform.

## Privacy & Data Management

A learner's study resources and conversations should remain personal.

Guruji AI is designed with user authentication, role-based access, separate personal libraries, and persistent database storage.

The application also uses external AI providers for supported AI interactions, with API credentials maintained through environment configuration.

---

## Future Enhancements

## Future Enhancements

- **Document OCR:** Support for scanned PDFs, images, and handwritten study content.
- **Advanced Retrieval:** Improved semantic search and more context-aware academic responses.
- **Learning Insights:** Student progress tracking, personalized revision recommendations, and adaptive practice.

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
git clone https://github.com/sharayukadu/Guruji-AI.git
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

Install dependencies:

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

### Documentation

- [Backend Documentation](backend/README.md)
- [Frontend Documentation](frontend/README.md)

**Configuration:** Keep API keys, database passwords, and `.env` files private. An AI provider API key may be required for live AI-generated responses.

---

**Guruji AI — Learn. Ask. Understand.**