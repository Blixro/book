# Docker Setup Instructions

Docker is required to run PostgreSQL, Redis, and Elasticsearch locally for development.

## Installing Docker on Windows

### Step 1: Download Docker Desktop

1. Visit: https://www.docker.com/products/docker-desktop
2. Download Docker Desktop for Windows
3. Run the installer

### Step 2: System Requirements

- Windows 10/11 64-bit: Pro, Enterprise, or Education (Build 19041 or higher)
- OR Windows 10/11 Home with WSL 2

### Step 3: Enable WSL 2 (if not already enabled)

```powershell
# Run as Administrator in PowerShell
wsl --install
```

Restart your computer after installation.

### Step 4: Install Docker Desktop

1. Run the Docker Desktop installer
2. Follow the installation wizard
3. Enable "Use WSL 2 instead of Hyper-V" if prompted
4. Complete the installation and restart

### Step 5: Verify Installation

```powershell
docker --version
docker-compose --version
```

You should see version numbers for both commands.

## Starting Services

Once Docker is installed:

```bash
# Navigate to project root
cd "C:\Users\vicky\Downloads\apnademand event bok"

# Start all services
docker-compose up -d

# Check services are running
docker-compose ps

# View logs
docker-compose logs -f
```

## Alternative: Cloud Services (Without Docker)

If you prefer not to install Docker, you can use cloud services:

### PostgreSQL
- **Neon.tech** (Free): https://neon.tech
- **Supabase** (Free): https://supabase.com
- **ElephantSQL** (Free): https://www.elephantsql.com

The backend `.env` already has a Neon.tech connection string configured as a fallback.

### Redis
- **Upstash** (Free): https://upstash.com
- **Redis Cloud** (Free): https://redis.com/try-free

Update `REDIS_URL` in `backend/.env` with your cloud Redis URL.

### Elasticsearch
- **Elastic Cloud** (Free trial): https://cloud.elastic.co
- **Bonsai** (Free): https://bonsai.io

Update `ELASTICSEARCH_NODE` in `backend/.env` with your cloud Elasticsearch URL.

## Docker Commands Reference

```bash
# Start services
docker-compose up -d

# Stop services
docker-compose down

# View running containers
docker ps

# View all containers
docker ps -a

# View logs
docker-compose logs -f [service-name]

# Restart a service
docker-compose restart [service-name]

# Remove all containers and volumes (WARNING: deletes data)
docker-compose down -v

# Execute command in container
docker exec -it [container-name] [command]

# Example: Access PostgreSQL
docker exec -it apnademand-postgres psql -U apnademand -d apnademand_db
```

## Troubleshooting Docker

### Issue: Docker Desktop won't start

**Solution**:
1. Ensure virtualization is enabled in BIOS
2. Check Windows features: Hyper-V or WSL 2
3. Restart Docker Desktop
4. Check Docker Desktop logs in system tray

### Issue: WSL 2 not installed

**Solution**:
```powershell
# Run as Administrator
wsl --install
wsl --set-default-version 2
```

### Issue: Port conflicts

**Solution**:
```bash
# Stop other services using the same ports
netstat -ano | findstr :5432  # PostgreSQL
netstat -ano | findstr :6379  # Redis
netstat -ano | findstr :9200  # Elasticsearch

# Kill process
taskkill /PID [PID] /F
```

## Next Steps

After Docker is installed and running:

1. Start Docker services: `docker-compose up -d`
2. Continue with [SETUP_GUIDE.md](./SETUP_GUIDE.md) Step 6 (Database Setup)
