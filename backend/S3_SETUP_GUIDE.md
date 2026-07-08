# AWS S3 Setup Guide

This guide will help you set up AWS S3 for file uploads in the ApnaDemand Event Booking Platform.

## Prerequisites

- AWS Account
- AWS CLI installed (optional but recommended)
- Access to AWS Console

## Step 1: Create S3 Bucket

### Option A: Using AWS Console

1. Log in to [AWS Console](https://console.aws.amazon.com/)
2. Navigate to S3 service
3. Click "Create bucket"
4. Configure the bucket:
   - **Bucket name**: `apnademand-uploads` (or your preferred name)
   - **AWS Region**: `ap-south-1` (Asia Pacific - Mumbai) or your preferred region
   - **Block Public Access settings**: Keep all enabled (we'll use signed URLs for access)
   - **Bucket Versioning**: Optional (recommended for production)
   - **Encryption**: Enable (AWS managed keys - SSE-S3)
5. Click "Create bucket"

### Option B: Using AWS CLI

```bash
# Create bucket
aws s3 mb s3://apnademand-uploads --region ap-south-1

# Enable encryption
aws s3api put-bucket-encryption \
  --bucket apnademand-uploads \
  --server-side-encryption-configuration '{
    "Rules": [{
      "ApplyServerSideEncryptionByDefault": {
        "SSEAlgorithm": "AES256"
      }
    }]
  }'
```

## Step 2: Create IAM User for Application

### Using AWS Console

1. Go to IAM service
2. Click "Users" → "Add users"
3. **User name**: `apnademand-s3-user`
4. **Access type**: Select "Programmatic access"
5. Click "Next: Permissions"
6. Click "Attach existing policies directly"
7. Create a custom policy (see below) or use `AmazonS3FullAccess` (not recommended for production)

### Custom IAM Policy (Recommended)

Create a custom policy with minimal required permissions:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "s3:PutObject",
        "s3:GetObject",
        "s3:DeleteObject",
        "s3:ListBucket",
        "s3:GetObjectAcl",
        "s3:PutObjectAcl",
        "s3:HeadObject"
      ],
      "Resource": [
        "arn:aws:s3:::apnademand-uploads",
        "arn:aws:s3:::apnademand-uploads/*"
      ]
    },
    {
      "Effect": "Allow",
      "Action": [
        "s3:PutBucketCors",
        "s3:GetBucketCors"
      ],
      "Resource": "arn:aws:s3:::apnademand-uploads"
    }
  ]
}
```

8. Complete user creation
9. **IMPORTANT**: Save the Access Key ID and Secret Access Key securely

## Step 3: Configure Environment Variables

Update your `.env` file in the backend directory:

```env
# AWS S3 Configuration
AWS_REGION=ap-south-1
AWS_ACCESS_KEY_ID=your_access_key_id_here
AWS_SECRET_ACCESS_KEY=your_secret_access_key_here
AWS_S3_BUCKET=apnademand-uploads
```

**Security Notes:**
- Never commit `.env` file to version control
- Use AWS IAM roles for EC2/ECS deployments in production
- Rotate access keys regularly
- Use AWS Secrets Manager or Parameter Store for production

## Step 4: Configure CORS for Direct Browser Uploads

Run the CORS setup script:

```bash
cd backend
npx tsx src/scripts/setup-s3-cors.ts
```

This will configure CORS to allow uploads from your frontend domains.

### Manual CORS Configuration (Alternative)

If you prefer to configure CORS manually through AWS Console:

1. Go to S3 bucket → Permissions tab
2. Scroll to "Cross-origin resource sharing (CORS)"
3. Click "Edit" and paste:

```json
[
  {
    "AllowedOrigins": [
      "http://localhost:5173",
      "http://localhost:5174",
      "http://localhost:5175",
      "https://yourdomain.com"
    ],
    "AllowedMethods": ["GET", "PUT", "POST", "DELETE", "HEAD"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

4. Update the `AllowedOrigins` with your production domains
5. Click "Save changes"

## Step 5: Test the Setup

### Test 1: Basic Upload Test

```bash
cd backend
npm run dev
```

In another terminal:

```bash
curl -X POST http://localhost:3000/api/upload/presigned-url \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -d '{
    "fileName": "test.jpg",
    "mimeType": "image/jpeg",
    "folder": "test"
  }'
```

### Test 2: Upload via Frontend

1. Start the frontend application
2. Log in as a user
3. Try uploading a profile picture or document
4. Verify the file appears in S3 bucket

## Folder Structure in S3

The application organizes files in the following structure:

```
apnademand-uploads/
├── general/              # General purpose uploads
├── images/               # Image uploads
├── documents/            # Document uploads (PDF, DOC, etc.)
├── vendors/              # Vendor-specific files
│   ├── documents/        # Business documents
│   └── photos/           # Business photos
├── services/             # Service-related media
│   ├── hotels/
│   ├── banquet-halls/
│   ├── salons/
│   └── ...
├── users/                # User profile pictures
└── agreements/           # Booking agreements (PDFs)
```

## File Processing Features

### Image Optimization

- **Automatic Resizing**: Images larger than 2048px are resized
- **Format Conversion**: Images converted to WebP for better compression (except PNG with transparency)
- **Quality**: WebP at 85% quality, PNG at 80% quality

### Thumbnail Generation

Three thumbnail sizes are generated for images:
- **Small**: 150x150px
- **Medium**: 300x300px
- **Large**: 600x600px

Thumbnails are stored with naming convention: `{original-name}-thumb-{size}.webp`

### File Validation

**Images:**
- Allowed types: JPEG, JPG, PNG, WebP, GIF
- Max size: 10MB

**Documents:**
- Allowed types: PDF, DOC, DOCX, XLS, XLSX
- Max size: 20MB

## Security Best Practices

### 1. Use Signed URLs

All private files use pre-signed URLs with expiration:
```typescript
// Valid for 1 hour
const signedUrl = await generateSignedUrl(fileKey, 3600);
```

### 2. Private by Default

Files are uploaded as private and accessed via signed URLs unless explicitly made public.

### 3. Server-Side Encryption

All files are encrypted at rest using AWS managed keys (SSE-S3).

### 4. Input Validation

All file uploads are validated for:
- File type (MIME type)
- File size
- Filename sanitization

### 5. Access Control

Use IAM policies with principle of least privilege.

## Production Considerations

### 1. CloudFront CDN

Set up CloudFront distribution in front of S3 for better performance:

```bash
# Create CloudFront distribution for your bucket
aws cloudfront create-distribution --distribution-config file://cloudfront-config.json
```

Update `.env`:
```env
AWS_CLOUDFRONT_DOMAIN=d1234567890.cloudfront.net
```

### 2. Lifecycle Policies

Configure lifecycle policies to manage storage costs:

- Move old files to S3 Glacier after 90 days
- Delete incomplete multipart uploads after 7 days
- Delete orphaned thumbnails

### 3. Monitoring

Enable S3 access logging and CloudWatch metrics:

```bash
aws s3api put-bucket-logging \
  --bucket apnademand-uploads \
  --bucket-logging-status file://logging-config.json
```

### 4. Backup

Enable versioning and cross-region replication for critical files.

### 5. Cost Optimization

- Use S3 Intelligent-Tiering for automatic cost optimization
- Implement cleanup of unused files
- Compress files before upload when possible

## Troubleshooting

### Issue: "Access Denied" errors

**Solution:**
1. Verify IAM user has correct permissions
2. Check bucket policy doesn't block the actions
3. Ensure access keys are correct in `.env`

### Issue: CORS errors in browser

**Solution:**
1. Verify CORS configuration is applied
2. Check AllowedOrigins includes your frontend URL
3. Ensure frontend sends correct headers
4. Check browser console for specific CORS error

### Issue: Images not optimized

**Solution:**
1. Verify `sharp` is installed: `npm list sharp`
2. Check system has required dependencies for sharp
3. Review server logs for optimization errors

### Issue: Presigned URLs expire too quickly

**Solution:**
Update expiration time in code:
```typescript
const url = await generateSignedUrl(key, 7200); // 2 hours
```

### Issue: Large file uploads fail

**Solution:**
1. Check file size limits in code
2. Verify Express body-parser limits
3. Check nginx/load balancer upload limits
4. Consider multipart upload for files > 100MB

## Additional Resources

- [AWS S3 Documentation](https://docs.aws.amazon.com/s3/)
- [AWS SDK for JavaScript v3](https://docs.aws.amazon.com/AWSJavaScriptSDK/v3/latest/)
- [Sharp Image Processing](https://sharp.pixelplumbing.com/)
- [Multer File Upload](https://github.com/expressjs/multer)

## Support

For issues or questions:
1. Check backend logs: `npm run dev`
2. Check S3 bucket access logs
3. Review CloudWatch metrics
4. Contact DevOps team for production issues
