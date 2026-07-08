#!/usr/bin/env tsx
/**
 * Script to configure CORS on the S3 bucket
 * Run with: npx tsx src/scripts/setup-s3-cors.ts
 */

import { S3Client, PutBucketCorsCommand, GetBucketCorsCommand } from "@aws-sdk/client-s3";
import { getCORSConfiguration } from "../services/s3.service";
import dotenv from "dotenv";

dotenv.config();

const bucketName = process.env.AWS_S3_BUCKET || "apnademand-uploads";
const region = process.env.AWS_REGION || "ap-south-1";

const s3Client = new S3Client({
  region,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || "",
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || "",
  },
});

async function setupCORS() {
  try {
    console.log(`Setting up CORS for bucket: ${bucketName}`);

    // Get CORS configuration
    const corsConfig = getCORSConfiguration();

    // Apply CORS configuration
    const command = new PutBucketCorsCommand({
      Bucket: bucketName,
      CORSConfiguration: corsConfig,
    });

    await s3Client.send(command);

    console.log("✅ CORS configuration applied successfully!");
    console.log("\nCORS Rules:");
    console.log(JSON.stringify(corsConfig, null, 2));

    // Verify by fetching current CORS
    const getCommand = new GetBucketCorsCommand({
      Bucket: bucketName,
    });

    const currentCors = await s3Client.send(getCommand);
    console.log("\n✅ Current CORS configuration verified:");
    console.log(JSON.stringify(currentCors.CORSRules, null, 2));
  } catch (error: any) {
    console.error("❌ Failed to setup CORS:", error.message);
    
    if (error.name === "NoSuchBucket") {
      console.error(`\nBucket "${bucketName}" does not exist. Please create it first.`);
    } else if (error.name === "AccessDenied") {
      console.error("\nAccess denied. Please check your AWS credentials and permissions.");
    }
    
    process.exit(1);
  }
}

// Run the setup
setupCORS();
