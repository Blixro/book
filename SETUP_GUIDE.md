# ApnaDemand Event Booking Platform - Setup Guide

This guide will walk you through setting up the complete development environment for the ApnaDemand Event Booking Platform.

## Prerequisites

Before you begin, ensure you have the following installed:

- **Node.js** v20.x or higher ([Download](https://nodejs.org/))
- **npm** v9.x or higher (comes with Node.js)
- **Docker Desktop** ([Download](https://www.docker.com/products/docker-desktop))
- **Git** ([Download](https://git-scm.com/downloads))
- **VS Code** or any code editor ([Download](https://code.visualstudio.com/))

## Project Structure

```
apnademand-event-bok/
├── backend/              # Node.js + Express + TypeScript
├── fronted/              # User-facing React app
├── vendor/               # Vendor dashboard React app
├── admin/                # Admin panel React app
├── docker-compose.yml    # Docker services configuration
├── .env.example          # Environment variables template
└── package.json          # Root package.json for scripts
```

## Step-by-Step Setup

### 1. Clone or Navigate to the Project

```bash
cd "C:\Users\vicky\Downloads\apnademand event bok"
```

### 2. Install Root Dependencies

```bash
npm install
```

This installs ESLint, Prettier, Husky, and lint-staged for code quality.

### 3. Install All Project Dependencies

```bash
# Install backend dependencies
cd backend
npm install

# Install user frontend dependencies
cd ../fronted
npm install

# Install vendor panel dependencies
cd ../vendor
npm install

# Install admin panel dependencies
cd ../admin
npm install

# Return to root
cd ..
```

Or use the convenience script:
```bash
npm run install:all
```

### 4. Set Up Environment Variables

#### Backend Environment

```bash
# Copy the example and edit with your values
cp backend/.env backend/.env.backup  # Backup existing if needed
```

The backend `.env` is already configured. Key settings:

- **Database**: Uses local PostgreSQL (Docker) by default
- **Redis**: Uses local Redis (Docker) with password `redis123`
- **Port**: Backend runs on port `3000`
- **JWT Secret**: Change in production!

#### Frontend Environment (Optional)

Create `.env` files for each frontend if you need custom API URLs:

```bash
# User frontend
cp fronted/.env.example fronted/.env

# Vendor panel
cp vendor/.env.example vendor/.env

# Admin panel
cp admin/.env.example admin/.env
```

Default API URL is `http://localhost:3000/api/v1`

### 5. Start Docker Services

Start PostgreSQL, Redis, and Elasticsearch:

```bash
docker-compose up -d
```

Verify services are running:

```bash
docker-compose ps
```

You should see:
- ✅ apnademand-postgres (Port 5432)
- ✅ apnademand-redis (Port 6379)
- ✅ apnademand-elasticsearch (Port 9200)
- ✅ apnademand-kibana (Port 5601)

**View logs** (if any issues):
```bash
docker-compose logs -f postgres
docker-compose logs -f redis
docker-compose logs -f elasticsearch
```

**Stop services**:
```bash
docker-compose down
```

### 6. Set Up Database

```bash
cd backend

# Generate Prisma Client (creates types from schema)
npm run db:generate

# Run database migrations (creates tables)
npm run db:migrate

# Seed initial data (admin user, categories, etc.)
npm run db:seed
```

**Troubleshooting Database Connection:**

If migrations fail, check:
1. PostgreSQL container is running: `docker ps`
2. Database URL is correct in `backend/.env`
3. Try connecting manually:
   ```bash
   docker exec -it apnademand-postgres psql -U apnademand -d apnademand_db
   ```

### 7. Start Development Servers

Open **4 separate terminal windows**:

#### Terminal 1: Backend API
```bash
cd backend
npm run dev
```
✅ Backend running at: http://localhost:3000

#### Terminal 2: User Frontend
```bash
cd fronted
npm run dev
```
✅ User app running at: http://localhost:5173

#### Terminal 3: Vendor Panel
```bash
cd vendor
npm run dev -- --port 5174
```
✅ Vendor panel running at: http://localhost:5174

#### Terminal 4: Admin Panel
```bash
cd admin
npm run dev -- --port 5175
```
✅ Admin panel running at: http://localhost:5175

### 8. Verify Setup

Open your browser and check:

1. **Backend Health**: http://localhost:3000/health
2. **User Frontend**: http://localhost:5173
3. **Vendor Panel**: http://localhost:5174
4. **Admin Panel**: http://localhost:5175
5. **Kibana (Elasticsearch UI)**: http://localhost:5601

## Development Workflow

### Running Tests

```bash
# Backend tests
cd backend
npm test

# Watch mode
npm run test:watch

# Coverage report
npm run test:coverage
```

### Code Quality

```bash
# Lint all projects
npm run lint

# Fix linting issues
npm run lint:fix

# Format code with Prettier
npm run format

# Check formatting
npm run format:check
```

### Database Management

```bash
cd backend

# Open Prisma Studio (GUI for database)
npm run db:studio

# Create new migration
npm run db:migrate

# Reset database (WARNING: deletes all data)
npm run db:push

# Re-seed database
npm run db:seed
```

### Building for Production

```bash
# Build all projects
npm run build:all

# Or build individually
npm run build:backend
npm run build:frontend
npm run build:vendor
npm run build:admin
```

## Useful Commands

### Docker Commands

```bash
# Start all services
docker-compose up -d

# Stop all services
docker-compose down

# View logs
docker-compose logs -f

# Restart a service
docker-compose restart postgres

# Remove all data (volumes)
docker-compose down -v
```

### Database Commands

```bash
# Access PostgreSQL CLI
docker exec -it apnademand-postgres psql -U apnademand -d apnademand_db

# Backup database
docker exec -t apnademand-postgres pg_dump -U apnademand apnademand_db > backup.sql

# Restore database
docker exec -i apnademand-postgres psql -U apnademand -d apnademand_db < backup.sql
```

### Redis Commands

```bash
# Access Redis CLI
docker exec -it apnademand-redis redis-cli -a redis123

# Check connection
docker exec -it apnademand-redis redis-cli -a redis123 ping
```

## Common Issues & Solutions

### Issue 1: Port Already in Use

**Error**: `Port 3000 is already in use`

**Solution**:
```bash
# Windows: Find and kill process
netstat -ano | findstr :3000
taskkill /PID <PID> /F

# Or change port in backend/.env
PORT=3001
```

### Issue 2: Docker Services Not Starting

**Error**: `Cannot connect to Docker daemon`

**Solution**:
1. Ensure Docker Desktop is running
2. Check Docker settings → Resources → WSL Integration (if on Windows)
3. Restart Docker Desktop

### Issue 3: Database Connection Failed

**Error**: `P1001: Can't reach database server`

**Solution**:
1. Check PostgreSQL container: `docker ps`
2. Verify DATABASE_URL in `backend/.env`
3. Check container logs: `docker-compose logs postgres`
4. Try restarting: `docker-compose restart postgres`

### Issue 4: Prisma Client Not Generated

**Error**: `Cannot find module '@prisma/client'`

**Solution**:
```bash
cd backend
npm run db:generate
```

### Issue 5: Husky Hook Failed

**Error**: `Husky hook failed`

**Solution**:
```bash
# Reinstall Husky
npx husky install
npx husky add .husky/pre-commit "npx lint-staged"
```

## Project Configuration Files

### ESLint (`.eslintrc.json`)
Configured with TypeScript support and recommended rules.

### Prettier (`.prettierrc.json`)
Configured with consistent code formatting rules.

### Husky (`.husky/`)
Pre-commit hooks to run linting and formatting before commits.

### Docker Compose (`docker-compose.yml`)
Defines PostgreSQL, Redis, Elasticsearch, and Kibana services.

### TypeScript (`tsconfig.json`)
Strict mode enabled for all projects.

## Next Steps

1. ✅ Complete this setup guide
2. 📝 Review the [Requirements Document](.kiro/specs/apna-demand-event-booking-platform/requirements.md)
3. 🎨 Review the [Design Document](.kiro/specs/apna-demand-event-booking-platform/design.md)
4. 📋 Check the [Tasks Document](.kiro/specs/apna-demand-event-booking-platform/tasks.md)
5. 🚀 Start implementing features!

## Support

For issues or questions:
1. Check this guide first
2. Review Docker logs: `docker-compose logs -f`
3. Check backend logs in the terminal
4. Verify environment variables in `.env` files

## Summary of URLs

| Service | URL | Credentials |
|---------|-----|-------------|
| Backend API | http://localhost:3000 | - |
| User Frontend | http://localhost:5173 | - |
| Vendor Panel | http://localhost:5174 | - |
| Admin Panel | http://localhost:5175 | - |
| PostgreSQL | localhost:5432 | User: apnademand<br>Pass: apnademand123<br>DB: apnademand_db |
| Redis | localhost:6379 | Pass: redis123 |
| Elasticsearch | http://localhost:9200 | No auth (dev) |
| Kibana | http://localhost:5601 | No auth (dev) |

Happy coding! 🎉
