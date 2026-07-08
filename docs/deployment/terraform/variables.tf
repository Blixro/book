# Input variables. Real values go in prod.tfvars (git-ignored).
# Task 86.1 — codified infra. APPLY DEFERRED.

variable "aws_region" {
  description = "AWS region to provision into."
  type        = string
  default     = "ap-south-1"
}

variable "environment" {
  description = "Deployment environment name (staging|production)."
  type        = string
  default     = "production"
}

# ---- Networking (attach to an existing VPC) --------------------------------
variable "vpc_id" {
  description = "Existing VPC ID to deploy data services into."
  type        = string
}

variable "private_subnet_ids" {
  description = "Private subnet IDs (>= 2 AZs) for RDS/ElastiCache/OpenSearch."
  type        = list(string)
}

variable "app_security_group_id" {
  description = "Security group of the app tier allowed to reach data stores."
  type        = string
}

# ---- RDS PostgreSQL --------------------------------------------------------
variable "db_instance_class" {
  type    = string
  default = "db.t4g.medium"
}

variable "db_allocated_storage" {
  type    = string
  default = 50
}

variable "db_name" {
  type    = string
  default = "apnademand_db"
}

variable "db_username" {
  type      = string
  sensitive = true
}

variable "db_password" {
  type      = string
  sensitive = true
}

variable "db_multi_az" {
  type    = bool
  default = true
}

# ---- ElastiCache Redis -----------------------------------------------------
variable "redis_node_type" {
  type    = string
  default = "cache.t4g.small"
}

# ---- OpenSearch ------------------------------------------------------------
variable "opensearch_instance_type" {
  type    = string
  default = "t3.small.search"
}

variable "opensearch_instance_count" {
  type    = number
  default = 2
}

# ---- S3 --------------------------------------------------------------------
variable "uploads_bucket_name" {
  type    = string
  default = "apnademand-uploads-prod"
}
