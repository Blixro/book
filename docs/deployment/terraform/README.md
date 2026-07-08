# Terraform — ApnaDemand infrastructure (skeleton)

> Task 86.1 — codified provisioning. **APPLY DEFERRED to a human operator.**

This is a documented starting point that captures the target AWS resources from
`../infrastructure.md`. It is intentionally minimal and uses placeholder values.
Review every resource and the `terraform plan` output before applying. Nothing
here runs automatically.

## Files

| File | Purpose |
|------|---------|
| `versions.tf` | Required Terraform + provider versions, remote state template |
| `variables.tf` | Input variables (region, sizing, credentials references) |
| `main.tf` | Core resources: VPC refs, RDS, ElastiCache, OpenSearch, S3 |
| `outputs.tf` | Endpoints consumed by the app (DB/Redis/ES hosts, bucket) |
| `prod.tfvars.example` | Example variable values — copy to `prod.tfvars` |

## Usage (operator)

```bash
cp prod.tfvars.example prod.tfvars     # fill in real values, keep OUT of git
terraform init                         # configure remote state first (versions.tf)
terraform plan  -var-file=prod.tfvars  # REVIEW carefully
terraform apply -var-file=prod.tfvars  # DEFERRED — requires billing-enabled creds
```

## Notes

- Networking (VPC/subnets/SGs) is referenced by ID via variables so this can
  attach to an existing VPC. Add a VPC module if provisioning from scratch.
- Secrets are NOT created here — store them in SSM/Secrets Manager and grant the
  ECS task role read access. See `../infrastructure.md` §4.
- ECS/ALB/CloudFront are described in `../infrastructure.md`; add modules as the
  team standardizes on a deployment target (Fargate vs single-VM compose).
- `*.tfvars` and `*.tfstate*` are git-ignored — never commit real values or state.
