# Core managed data services for ApnaDemand.
# Task 86.1 — codified infra. APPLY DEFERRED — review plan before apply.
#
# Scope: RDS Postgres, ElastiCache Redis, OpenSearch, S3 uploads bucket.
# Out of scope here (see ../infrastructure.md): VPC creation, ECS/ALB,
# CloudFront, ACM, Route53, IAM roles, Secrets Manager entries.

# ---- Subnet groups ---------------------------------------------------------
resource "aws_db_subnet_group" "this" {
  name       = "apnademand-${var.environment}-db"
  subnet_ids = var.private_subnet_ids
}

resource "aws_elasticache_subnet_group" "this" {
  name       = "apnademand-${var.environment}-redis"
  subnet_ids = var.private_subnet_ids
}

# ---- Data-tier security group ----------------------------------------------
# Allows the app tier (var.app_security_group_id) to reach data ports only.
resource "aws_security_group" "data" {
  name        = "apnademand-${var.environment}-data"
  description = "Data stores reachable only from the app tier"
  vpc_id      = var.vpc_id
}

locals {
  data_ports = { postgres = 5432, redis = 6379, opensearch = 443 }
}

resource "aws_security_group_rule" "data_ingress" {
  for_each                 = local.data_ports
  type                     = "ingress"
  from_port                = each.value
  to_port                  = each.value
  protocol                 = "tcp"
  security_group_id        = aws_security_group.data.id
  source_security_group_id = var.app_security_group_id
}

# ---- RDS PostgreSQL --------------------------------------------------------
resource "aws_db_instance" "postgres" {
  identifier              = "apnademand-${var.environment}"
  engine                  = "postgres"
  engine_version          = "15"
  instance_class          = var.db_instance_class
  allocated_storage       = var.db_allocated_storage
  storage_type            = "gp3"
  db_name                 = var.db_name
  username                = var.db_username
  password                = var.db_password
  multi_az                = var.db_multi_az
  db_subnet_group_name    = aws_db_subnet_group.this.name
  vpc_security_group_ids  = [aws_security_group.data.id]
  backup_retention_period = 14
  deletion_protection     = true
  skip_final_snapshot     = false
  final_snapshot_identifier = "apnademand-${var.environment}-final"
  storage_encrypted       = true
  apply_immediately       = false
}

# ---- ElastiCache Redis -----------------------------------------------------
resource "aws_elasticache_replication_group" "redis" {
  replication_group_id       = "apnademand-${var.environment}"
  description                = "ApnaDemand cache / sessions / rate limiting"
  engine                     = "redis"
  engine_version             = "7.1"
  node_type                  = var.redis_node_type
  num_cache_clusters         = 1
  port                       = 6379
  subnet_group_name          = aws_elasticache_subnet_group.this.name
  security_group_ids         = [aws_security_group.data.id]
  at_rest_encryption_enabled = true
  transit_encryption_enabled = true
}

# ---- OpenSearch (Elasticsearch-compatible) ---------------------------------
resource "aws_opensearch_domain" "search" {
  domain_name    = "apnademand-${var.environment}"
  engine_version = "OpenSearch_2.11"

  cluster_config {
    instance_type  = var.opensearch_instance_type
    instance_count = var.opensearch_instance_count
  }

  ebs_options {
    ebs_enabled = true
    volume_size = 20
  }

  encrypt_at_rest { enabled = true }
  node_to_node_encryption { enabled = true }
  domain_endpoint_options { enforce_https = true }

  vpc_options {
    subnet_ids         = slice(var.private_subnet_ids, 0, 1)
    security_group_ids = [aws_security_group.data.id]
  }
}

# ---- S3 uploads bucket ------------------------------------------------------
resource "aws_s3_bucket" "uploads" {
  bucket = var.uploads_bucket_name
}

resource "aws_s3_bucket_public_access_block" "uploads" {
  bucket                  = aws_s3_bucket.uploads.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_server_side_encryption_configuration" "uploads" {
  bucket = aws_s3_bucket.uploads.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}
