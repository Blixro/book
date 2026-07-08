# S3 Service Documentation

## Overview

The S3 service provides comprehensive file upload, storage, and management capabilities for the ApnaDemand Event Booking Platform. It handles images, documents, and other media files with automatic optimization, thumbnail generation, and secure access control.

## Features

### 1. File Upload
- **Supported Image Formats**: JPEG, JPG, PNG, WebP, GIF
- **Supported Document Formats**: PDF, DOC, DOCX, XLS, XLSX
- **Size Limits**: 
  - Images: 10MB
  - Documents: 20MB

### 2. Image Optimization
- Automatic resizing of large images (max 2048px)
- Conversion to WebP format for better compression
- Quality optimization (85% for WebP, 80% for PNG)
- Preserves PNG transparency when needed

### 3. Thumbnail Generation
- **Three sizes available**:
  - Small: 150x150px
  - Medium: 300x300px
  - Large: 600x600px
- Automatic cropping to fit dimensions
- WebP format for all thumbnails

### 4. Secure Access
- Private files by default
- Pre-signed URLs with expiration
- Presigned upload URLs for direct browser uploads
- Configurable CORS for browser access

### 5. File Management
- File existence checking
- Metadata retrieval
- File copying and moving
- Bulk deletion

## Usage Examples

### Basic Image Upload

```typescript
import * as s3Service from './services/s3.service';

// Upload an image with thumbnails
const result = await s3Service.uploadFile(
  fileBuffer,
  'profile-picture.jpg',
  'image/jpeg',
  {
    folder: 'users/profiles',
    generateThumbnails: true,
    thumbnailSizes: ['small', 'medium', 'large'],
    makePublic: false
  }
);

console.log('File uploaded:', result.key);
console.log('Main URL:', result.url);
console.log('Small thumbnail:', result.thumbnails.small.url);
```

### Document Upload

```typescript
// Upload a document (no thumbnails)
const result = await s3Service.uploadFile(
  pdfBuffer,
  'contract.pdf',
  'application/pdf',
  {
    folder: 'agreements',
    makePublic: false
  }
);

console.log('Document uploaded:', result.key);
console.log('Document URL:', result.url);
```

### Generate Presigned Upload URL

```typescript
// For direct browser uploads
const { key, url } = await s3Service.generatePresignedUploadUrl(
  'user-upload.jpg',
  'image/jpeg',
  'temp',
  3600 // Expires in 1 hour
);

// Send URL to frontend
res.json({ uploadUrl: url, fileKey: key });
```

### Get Signed Download URL

```typescript
// Generate temporary access URL
const signedUrl = await s3Service.generateSignedUrl(
  fileKey,
  3600 // Valid for 1 hour
);

// Return to client
res.json({ downloadUrl: signedUrl });
```

### Multiple File Upload

```typescript
const files = [
  { buffer: buffer1, originalName: 'photo1.jpg', mimeType: 'image/jpeg' },
  { buffer: buffer2, originalName: 'photo2.jpg', mimeType: 'image/jpeg' },
  { buffer: buffer3, originalName: 'photo3.jpg', mimeType: 'image/jpeg' }
];

const results = await s3Service.uploadMultipleFiles(files, {
  folder: 'gallery',
  generateThumbnails: true,
  thumbnailSizes: ['small', 'medium']
});

results.forEach(result => {
  console.log('Uploaded:', result.key);
});
```

### File Validation

```typescript
// Validate before upload
const validation = s3Service.validateFile(
  'image/jpeg',
  fileSize,
  'images'
);

if (!validation.valid) {
  throw new Error(validation.error);
}
```

### Delete Files

```typescript
// Delete single file
await s3Service.deleteFile(fileKey);

// Delete multiple files
await s3Service.deleteFiles([key1, key2, key3]);
```

### Check File Existence

```typescript
const exists = await s3Service.fileExists(fileKey);

if (!exists) {
  throw new Error('File not found');
}
```

### Get File Metadata

```typescript
const metadata = await s3Service.getFileMetadata(fileKey);

console.log('Size:', metadata.size);
console.log('Content Type:', metadata.contentType);
console.log('Last Modified:', metadata.lastModified);
```

## API Endpoints

### POST /api/upload
Upload a single file (image or document)

**Request:**
```bash
curl -X POST http://localhost:3000/api/upload \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -F "file=@image.jpg" \
  -F "folder=test" \
  -F "generateThumbnails=true"
```

**Response:**
```json
{
  "success": true,
  "data": {
    "key": "test/1234567890-abc123-image.webp",
    "url": "https://...",
    "thumbnails": {
      "small": {
        "key": "test/1234567890-abc123-image-thumb-small.webp",
        "url": "https://..."
      },
      "medium": {
        "key": "test/1234567890-abc123-image-thumb-medium.webp",
        "url": "https://..."
      }
    },
    "size": 123456,
    "mimeType": "image/webp"
  }
}
```

### POST /api/upload/image
Upload an image with automatic thumbnail generation

**Request:**
```bash
curl -X POST http://localhost:3000/api/upload/image \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -F "image=@photo.jpg" \
  -F "folder=photos"
```

### POST /api/upload/document
Upload a document (PDF, DOC, etc.)

**Request:**
```bash
curl -X POST http://localhost:3000/api/upload/document \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -F "document=@contract.pdf" \
  -F "folder=documents"
```

### POST /api/upload/multiple
Upload multiple files at once (max 10 files)

**Request:**
```bash
curl -X POST http://localhost:3000/api/upload/multiple \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -F "files=@image1.jpg" \
  -F "files=@image2.jpg" \
  -F "files=@image3.jpg" \
  -F "folder=gallery"
```

### POST /api/upload/presigned-url
Generate a presigned URL for direct browser upload

**Request:**
```bash
curl -X POST http://localhost:3000/api/upload/presigned-url \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "fileName": "upload.jpg",
    "mimeType": "image/jpeg",
    "folder": "temp"
  }'
```

**Response:**
```json
{
  "success": true,
  "data": {
    "key": "temp/1234567890-abc123-upload.jpg",
    "uploadUrl": "https://...",
    "expiresIn": 3600
  }
}
```

### GET /api/upload/signed-url/:key
Get a signed URL for accessing a private file

**Request:**
```bash
curl -X GET http://localhost:3000/api/upload/signed-url/test/file.jpg \
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Response:**
```json
{
  "success": true,
  "data": {
    "key": "test/file.jpg",
    "url": "https://...",
    "expiresIn": 3600
  }
}
```

### DELETE /api/upload/:key
Delete a file

**Request:**
```bash
curl -X DELETE http://localhost:3000/api/upload/test/file.jpg \
  -H "Authorization: Bearer YOUR_TOKEN"
```

### GET /api/upload/metadata/:key
Get file metadata

**Request:**
```bash
curl -X GET http://localhost:3000/api/upload/metadata/test/file.jpg \
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Response:**
```json
{
  "success": true,
  "data": {
    "key": "test/file.jpg",
    "size": 123456,
    "contentType": "image/jpeg",
    "lastModified": "2024-01-15T10:30:00Z"
  }
}
```

## Folder Structure

Organize files using a logical folder structure:

```
apnademand-uploads/
├── users/
│   └── profiles/          # User profile pictures
├── vendors/
│   ├── documents/         # Business registration documents
│   ├── photos/            # Vendor business photos
│   └── logos/             # Vendor logos
├── services/
│   ├── hotels/            # Hotel service images
│   ├── banquet-halls/     # Banquet hall images
│   ├── salons/            # Salon portfolio images
│   ├── photography/       # Photography service samples
│   ├── catering/          # Catering menu images
│   ├── dj/                # DJ equipment photos
│   └── tent-house/        # Tent house inventory photos
├── agreements/            # Booking agreement PDFs
├── temp/                  # Temporary uploads (cleanup after 24h)
└── general/               # General purpose uploads
```

## Error Handling

```typescript
try {
  const result = await s3Service.uploadFile(buffer, fileName, mimeType);
  // Handle success
} catch (error) {
  if (error.name === 'NoSuchBucket') {
    // Bucket doesn't exist
  } else if (error.name === 'AccessDenied') {
    // Invalid credentials or insufficient permissions
  } else {
    // Other errors
  }
}
```

## Best Practices

### 1. Validate Before Upload
```typescript
const validation = s3Service.validateFile(mimeType, fileSize, category);
if (!validation.valid) {
  return res.status(400).json({ error: validation.error });
}
```

### 2. Use Appropriate Folders
```typescript
// Good - organized structure
const userProfileResult = await uploadFile(buffer, name, type, {
  folder: 'users/profiles'
});

// Bad - everything in root
const result = await uploadFile(buffer, name, type);
```

### 3. Generate Thumbnails for Display Images
```typescript
// For gallery images, service photos, etc.
const result = await uploadFile(buffer, name, type, {
  generateThumbnails: true,
  thumbnailSizes: ['small', 'medium', 'large']
});
```

### 4. Use Signed URLs for Private Content
```typescript
// Don't expose S3 keys directly
// Use signed URLs with expiration
const signedUrl = await generateSignedUrl(fileKey, 3600);
res.json({ url: signedUrl });
```

### 5. Clean Up Unused Files
```typescript
// When deleting records, also delete associated files
await s3Service.deleteFiles([
  booking.agreementUrl,
  ...booking.attachments
]);
```

### 6. Handle Errors Gracefully
```typescript
try {
  await s3Service.uploadFile(buffer, name, type);
} catch (error) {
  logger.error('S3 upload failed:', error);
  throw new AppError('File upload failed', 500);
}
```

## Testing

### Unit Tests
```bash
npm test -- s3.service.test.ts
```

### Integration Tests
```bash
# Requires AWS credentials
RUN_INTEGRATION_TESTS=true npm test -- s3.service.integration.test.ts
```

### Manual Testing
```bash
# 1. Start server
npm run dev

# 2. Upload file
curl -X POST http://localhost:3000/api/upload \
  -H "Authorization: Bearer TOKEN" \
  -F "file=@test.jpg"

# 3. Verify in S3 console or using AWS CLI
aws s3 ls s3://apnademand-uploads/
```

## Performance Considerations

### 1. Parallel Uploads
```typescript
// Upload multiple files in parallel
const uploadPromises = files.map(file => 
  s3Service.uploadFile(file.buffer, file.name, file.type)
);
const results = await Promise.all(uploadPromises);
```

### 2. Thumbnail Generation
- Thumbnails are generated asynchronously
- Use appropriate sizes (don't generate unnecessary sizes)
- Consider lazy thumbnail generation for rarely viewed images

### 3. Signed URL Caching
```typescript
// Cache signed URLs in Redis
const cachedUrl = await redis.get(`s3:url:${fileKey}`);
if (cachedUrl) return cachedUrl;

const signedUrl = await generateSignedUrl(fileKey, 3600);
await redis.setex(`s3:url:${fileKey}`, 3000, signedUrl);
return signedUrl;
```

## Security Considerations

### 1. File Type Validation
- Always validate MIME types server-side
- Don't trust client-provided file types
- Use magic number validation for extra security

### 2. File Size Limits
- Enforce size limits to prevent abuse
- Consider user quotas for storage

### 3. Access Control
- Use IAM roles with minimal permissions
- Implement authorization checks before file operations
- Don't expose S3 keys directly to users

### 4. Signed URL Expiration
- Use short expiration times (1-2 hours)
- Refresh URLs as needed
- Revoke access by not generating new URLs

### 5. Content Security
- Sanitize file names
- Strip EXIF data from user-uploaded images
- Scan uploaded files for malware in production

## Troubleshooting

### Upload Fails with "Access Denied"
- Check AWS credentials in .env
- Verify IAM user has PutObject permission
- Check bucket policy

### Thumbnails Not Generated
- Verify sharp library is installed
- Check for errors in server logs
- Ensure sufficient memory for image processing

### CORS Errors
- Run CORS setup script: `npm run s3:setup-cors`
- Verify AllowedOrigins includes your frontend URL
- Check browser console for specific CORS error

### Large Files Timeout
- Increase Express body size limit
- Consider multipart upload for files > 100MB
- Check load balancer/proxy timeout settings

## Maintenance

### Cleanup Old Files
```typescript
// Example cleanup job
async function cleanupOldTempFiles() {
  const prefix = 'temp/';
  const maxAge = 24 * 60 * 60 * 1000; // 24 hours
  
  // List files, check age, delete old ones
  // Implementation depends on your needs
}
```

### Monitor Storage Usage
```typescript
// Track uploaded file sizes
await prisma.fileUploads.aggregate({
  _sum: { size: true }
});
```

### Backup Critical Files
- Enable versioning on S3 bucket
- Set up cross-region replication
- Regular backups of important data

## References

- [AWS S3 Documentation](https://docs.aws.amazon.com/s3/)
- [Sharp Image Processing](https://sharp.pixelplumbing.com/)
- [Multer File Upload](https://github.com/expressjs/multer)
- [AWS SDK v3 for JavaScript](https://docs.aws.amazon.com/AWSJavaScriptSDK/v3/latest/)
