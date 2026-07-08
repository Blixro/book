# ApnaDemand Event Booking Platform

A comprehensive multi-vendor event booking platform featuring Banquet Halls, Hotels, Salons, Tent Houses, Photography, Catering, and DJ services with advanced booking workflows, milestone payments, and quote negotiations.

## 🚀 Technology Stack

### Backend
- **Runtime**: Node.js 20+ with TypeScript
- **Framework**: Express.js
- **ORM**: Prisma
- **Database**: PostgreSQL 15+
- **Cache**: Redis 7+
- **Search**: Elasticsearch 8+

### Frontend
- **Framework**: React 18+ with TypeScript
- **UI Library**: Tailwind CSS + Ant Design
- **State Management**: Redux Toolkit
- **Build Tool**: Vite

## 📁 Project Structure

```
apnademand-event-bok/
├── backend/              # Node.js + Express + TypeScript backend
│   ├── src/
│   │   ├── config/       # Configuration files
│   │   ├── middleware/   # Express middleware
│   │   ├── routes/       # API routes
│   │   ├── utils/        # Utility functions
│   │   ├── validators/   # Zod validation schemas
│   │   └── seeds/        # Database seeders
│   ├── prisma/           # Prisma schema and migrations
│   └── package.json
│
├── fronted/              # User frontend (React + TypeScript)
│   ├── src/
│   └── package.json
│
├── vendor/               # Vendor panel (React + TypeScript)
│   ├── src/
│   └── package.json
│
├── admin/                # Admin panel (React + TypeScript)
│   ├── src/
│   └── package.json
│
├── docker-compose.yml    # Docker services configuration
├── .eslintrc.json        # ESLint configuration
├── .prettierrc.json      # Prettier configuration
└── .env.example          # Environment variables template

```

## 🛠️ Getting Started

### Prerequisites
- Node.js 20+ LTS
- Docker and Docker Compose
- npm or yarn

### 1. Clone and Install

```bash
# Install root dependencies (ESLint, Prettier, Husky)
npm install

# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ../fronted
npm install

# Install vendor panel dependencies
cd ../vendor
npm install

# Install admin panel dependencies
cd ../admin
npm install
```

### 2. Setup Environment Variables

```bash
# Copy the example environment file
cp .env.example backend/.env

# Edit backend/.env with your configuration
```

### 3. Start Docker Services

```bash
# Start PostgreSQL, Redis, and Elasticsearch
docker-compose up -d

# Check services are running
docker-compose ps
```

### 4. Setup Database

```bash
cd backend

# Generate Prisma Client
npm run db:generate

# Run migrations
npm run db:migrate

# Seed initial data
npm run db:seed
```

### 5. Start Development Servers

Open 4 terminal windows:

```bash
# Terminal 1: Backend API (Port 3000)
cd backend
npm run dev

# Terminal 2: User Frontend (Port 5173)
cd fronted
npm run dev

# Terminal 3: Vendor Panel (Port 5174)
cd vendor
npm run dev -- --port 5174

# Terminal 4: Admin Panel (Port 5175)
cd admin
npm run dev -- --port 5175
```

## 📦 Available Scripts

### Root Level
```bash
npm run lint              # Run ESLint on all projects
npm run format            # Format code with Prettier
npm run format:check      # Check code formatting
```

### Backend
```bash
npm run dev               # Start development server with hot reload
npm run build             # Build for production
npm run start             # Start production server
npm run db:generate       # Generate Prisma Client
npm run db:push           # Push schema to database
npm run db:migrate        # Run migrations
npm run db:seed           # Seed database with initial data
npm test                  # Run tests
```

### Frontend Projects (fronted, vendor, admin)
```bash
npm run dev               # Start development server
npm run build             # Build for production
npm run preview           # Preview production build
```

## 🐳 Docker Services

The `docker-compose.yml` file includes:

- **PostgreSQL** (Port 5432): Main database
- **Redis** (Port 6379): Caching and session storage
- **Elasticsearch** (Port 9200): Full-text search engine
- **Kibana** (Port 5601): Elasticsearch management UI

```bash
# Start all services
docker-compose up -d

# Stop all services
docker-compose down

# View logs
docker-compose logs -f

# Restart a service
docker-compose restart postgres
```

## 🔑 Default Access

### Development URLs
- **Backend API**: http://localhost:3000
- **User Frontend**: http://localhost:5173
- **Vendor Panel**: http://localhost:5174
- **Admin Panel**: http://localhost:5175
- **Kibana**: http://localhost:5601

### Database
- **PostgreSQL**: localhost:5432
- **User**: apnademand
- **Password**: apnademand123
- **Database**: apnademand_db

### Redis
- **Host**: localhost:6379
- **Password**: redis123

## 🧪 Testing

```bash
# Run backend tests
cd backend
npm test

# Run tests with coverage
npm test -- --coverage
```

## 📝 Code Quality

### ESLint
```bash
# Lint all projects
npm run lint

# Lint specific project
cd backend && npm run lint
```

### Prettier
```bash
# Format all code
npm run format

# Check formatting
npm run format:check
```

### Husky Pre-commit Hooks
Pre-commit hooks are configured to:
- Run ESLint on staged files
- Run Prettier on staged files
- Ensure TypeScript compiles without errors

## 🏗️ Architecture

This platform uses a **Modular Monolith** architecture with clear service boundaries:

- **Auth Service**: User authentication and authorization
- **Vendor Service**: Vendor management and onboarding
- **Booking Service**: Booking lifecycle management
- **Payment Service**: Payment processing with Razorpay
- **Escrow Service**: Milestone-based payment escrow
- **Quote Service**: Quote request and negotiation
- **Search Service**: Elasticsearch-powered search
- **Notification Service**: SMS and Email notifications
- **Media Service**: File upload to AWS S3

## 📚 Documentation

- [Requirements Document](.kiro/specs/apna-demand-event-booking-platform/requirements.md)
- [Technical Design](.kiro/specs/apna-demand-event-booking-platform/design.md)
- [Implementation Tasks](.kiro/specs/apna-demand-event-booking-platform/tasks.md)

## 🤝 Contributing

1. Create a feature branch from `main`
2. Make your changes
3. Ensure tests pass and code is formatted
4. Submit a pull request

## 📄 License

Proprietary - All rights reserved
