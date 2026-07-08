# Required versions and (templated) remote state backend.
# Task 86.1 — codified infra. APPLY DEFERRED.

terraform {
  required_version = ">= 1.5.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.5"
    }
  }

  # Configure remote state BEFORE team use. Create the bucket + lock table
  # out-of-band (or in a separate bootstrap workspace), then uncomment:
  #
  # backend "s3" {
  #   bucket         = "apnademand-tfstate"
  #   key            = "prod/infra.tfstate"
  #   region         = "ap-south-1"
  #   dynamodb_table = "apnademand-tflock"
  #   encrypt        = true
  # }
}

provider "aws" {
  region = var.aws_region

  default_tags {
    tags = {
      project   = "apnademand"
      env       = var.environment
      managedby = "terraform"
    }
  }
}
