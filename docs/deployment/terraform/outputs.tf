# Outputs consumed when wiring the app's runtime secrets / env vars.
# Task 86.1 — codified infra. APPLY DEFERRED.

output "database_endpoint" {
  description = "RDS endpoint — build DATABASE_URL from this."
  value       = aws_db_instance.postgres.endpoint
}

output "redis_primary_endpoint" {
  description = "ElastiCache primary endpoint — build REDIS_URL from this."
  value       = aws_elasticache_replication_group.redis.primary_endpoint_address
}

output "opensearch_endpoint" {
  description = "OpenSearch endpoint — set as ELASTICSEARCH_NODE (https://...)."
  value       = aws_opensearch_domain.search.endpoint
}

output "uploads_bucket" {
  description = "S3 bucket name — set as AWS_S3_BUCKET."
  value       = aws_s3_bucket.uploads.bucket
}

output "data_security_group_id" {
  value = aws_security_group.data.id
}
