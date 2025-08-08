import { ServiceBusClient, ServiceBusReceiver, ServiceBusSender } from '@azure/service-bus';
import { CosmosClient, Container } from '@azure/cosmos';
import {
  ProcessingJob,
  JobStatus,
  JobType,
  JobPriority,
  ProcessingStatus
} from '../types/document.types';

interface QueueMessage {
  jobId: string;
  documentId: string;
  municipalityId: string;
  jobType: JobType;
  priority: JobPriority;
  metadata: any;
  retryCount: number;
  scheduledEnqueueTime?: Date;
}

interface QueueConfig {
  connectionString: string;
  queueName: string;
  deadLetterQueue: string;
  maxConcurrentCalls: number;
  maxRetries: number;
  visibilityTimeout: number;
}

export class ProcessingQueue {
  private serviceBusClient: ServiceBusClient;
  private sender: ServiceBusSender;
  private receiver: ServiceBusReceiver;
  private cosmosClient: CosmosClient;
  private jobsContainer: Container;
  private config: QueueConfig;
  private isProcessing = false;
  private activeJobs = new Map<string, NodeJS.Timeout>();

  constructor(
    queueConfig: QueueConfig,
    cosmosEndpoint: string,
    cosmosKey: string,
    databaseId: string
  ) {
    this.config = queueConfig;
    this.serviceBusClient = new ServiceBusClient(queueConfig.connectionString);
    this.sender = this.serviceBusClient.createSender(queueConfig.queueName);
    this.receiver = this.serviceBusClient.createReceiver(queueConfig.queueName);

    this.cosmosClient = new CosmosClient({
      endpoint: cosmosEndpoint,
      key: cosmosKey
    });
    
    const database = this.cosmosClient.database(databaseId);
    this.jobsContainer = database.container('processing-jobs');
  }

  async enqueueJob(job: ProcessingJob): Promise<void> {
    try {
      const message: QueueMessage = {
        jobId: job.id,
        documentId: job.documentId,
        municipalityId: job.municipalityId,
        jobType: job.type,
        priority: job.priority,
        metadata: job.metadata,
        retryCount: 0
      };

      // Set delivery delay for low priority jobs
      const deliveryDelay = this.calculateDeliveryDelay(job.priority);
      
      await this.sender.sendMessages({
        body: message,
        messageId: job.id,
        sessionId: job.municipalityId, // Use municipality as session for ordered processing
        timeToLive: 24 * 60 * 60 * 1000, // 24 hours
        scheduledEnqueueTime: deliveryDelay > 0 ? new Date(Date.now() + deliveryDelay) : undefined
      });

      console.log(`Job ${job.id} enqueued successfully`);

    } catch (error) {
      console.error('Error enqueuing job:', error);
      throw new Error(`Failed to enqueue job: ${error.message}`);
    }
  }

  async startProcessing(messageHandler: (message: QueueMessage) => Promise<void>): Promise<void> {
    if (this.isProcessing) {
      console.log('Processing already started');
      return;
    }

    this.isProcessing = true;
    console.log(`Starting message processing with ${this.config.maxConcurrentCalls} concurrent calls`);

    this.receiver.subscribe({
      processMessage: async (message) => {
        const queueMessage = message.body as QueueMessage;
        const jobId = queueMessage.jobId;

        try {
          console.log(`Processing job: ${jobId}`);
          
          // Update job status to running
          await this.updateJobStatus(jobId, JobStatus.RUNNING, 'Processing started');

          // Set timeout for job processing
          const timeoutHandle = setTimeout(async () => {
            console.warn(`Job ${jobId} timed out`);
            await this.handleJobTimeout(jobId);
          }, this.config.visibilityTimeout);

          this.activeJobs.set(jobId, timeoutHandle);

          // Process the message
          await messageHandler(queueMessage);

          // Clear timeout and complete message
          clearTimeout(timeoutHandle);
          this.activeJobs.delete(jobId);
          
          await message.complete();
          await this.updateJobStatus(jobId, JobStatus.COMPLETED, 'Processing completed successfully');

          console.log(`Job ${jobId} completed successfully`);

        } catch (error) {
          console.error(`Error processing job ${jobId}:`, error);
          
          // Clear timeout
          const timeoutHandle = this.activeJobs.get(jobId);
          if (timeoutHandle) {
            clearTimeout(timeoutHandle);
            this.activeJobs.delete(jobId);
          }

          // Handle retry logic
          await this.handleJobError(message, queueMessage, error);
        }
      },
      processError: async (error) => {
        console.error('Queue processing error:', error);
        // Log error but don't stop processing
      }
    }, {
      maxConcurrentCalls: this.config.maxConcurrentCalls,
      maxAutoRenewLockDurationInMs: 5 * 60 * 1000, // 5 minutes
    });

    console.log('Message processing started');
  }

  async stopProcessing(): Promise<void> {
    if (!this.isProcessing) {
      console.log('Processing already stopped');
      return;
    }

    console.log('Stopping message processing...');
    this.isProcessing = false;

    // Cancel active jobs
    for (const [jobId, timeoutHandle] of this.activeJobs) {
      clearTimeout(timeoutHandle);
      await this.updateJobStatus(jobId, JobStatus.CANCELLED, 'Processing stopped');
    }
    this.activeJobs.clear();

    // Close receiver
    await this.receiver.close();

    console.log('Message processing stopped');
  }

  private calculateDeliveryDelay(priority: JobPriority): number {
    switch (priority) {
      case JobPriority.CRITICAL:
        return 0; // Immediate processing
      case JobPriority.HIGH:
        return 5 * 1000; // 5 seconds
      case JobPriority.NORMAL:
        return 30 * 1000; // 30 seconds
      case JobPriority.LOW:
        return 2 * 60 * 1000; // 2 minutes
      default:
        return 30 * 1000;
    }
  }

  private async handleJobError(
    message: any,
    queueMessage: QueueMessage,
    error: Error
  ): Promise<void> {
    const jobId = queueMessage.jobId;
    const currentRetry = queueMessage.retryCount || 0;

    if (currentRetry < this.config.maxRetries) {
      // Retry the job
      const retryDelay = this.calculateRetryDelay(currentRetry);
      
      console.log(`Retrying job ${jobId} (attempt ${currentRetry + 1}/${this.config.maxRetries}) in ${retryDelay}ms`);
      
      // Update retry count and reschedule
      queueMessage.retryCount = currentRetry + 1;
      queueMessage.scheduledEnqueueTime = new Date(Date.now() + retryDelay);

      await this.sender.sendMessages({
        body: queueMessage,
        messageId: `${jobId}-retry-${currentRetry + 1}`,
        sessionId: queueMessage.municipalityId,
        scheduledEnqueueTime: queueMessage.scheduledEnqueueTime
      });

      await this.updateJobStatus(
        jobId, 
        JobStatus.RETRYING, 
        `Retry ${currentRetry + 1}/${this.config.maxRetries}: ${error.message}`
      );

      await message.complete();

    } else {
      // Max retries exceeded, send to dead letter queue
      console.error(`Job ${jobId} exceeded max retries, moving to dead letter queue`);
      
      await this.updateJobStatus(
        jobId, 
        JobStatus.FAILED, 
        `Max retries exceeded: ${error.message}`
      );

      await message.deadLetter({
        deadLetterReason: 'MaxRetries',
        deadLetterErrorDescription: error.message
      });
    }
  }

  private async handleJobTimeout(jobId: string): Promise<void> {
    console.warn(`Job ${jobId} processing timed out`);
    
    try {
      await this.updateJobStatus(
        jobId, 
        JobStatus.FAILED, 
        'Processing timed out'
      );
    } catch (error) {
      console.error(`Error updating timeout status for job ${jobId}:`, error);
    }

    this.activeJobs.delete(jobId);
  }

  private calculateRetryDelay(retryCount: number): number {
    // Exponential backoff with jitter
    const baseDelay = Math.pow(2, retryCount) * 1000; // 1s, 2s, 4s, 8s...
    const jitter = Math.random() * 1000; // Add up to 1 second of jitter
    return Math.min(baseDelay + jitter, 5 * 60 * 1000); // Cap at 5 minutes
  }

  async updateJobStatus(
    jobId: string, 
    status: JobStatus, 
    message?: string,
    progress?: number
  ): Promise<void> {
    try {
      const { resource: job } = await this.jobsContainer.item(jobId, jobId).read();
      
      if (job) {
        job.status = status;
        job.progress = progress !== undefined ? progress : job.progress;
        
        if (message) {
          job.error = message;
        }

        if (status === JobStatus.RUNNING && !job.startedAt) {
          job.startedAt = new Date();
        }

        if (status === JobStatus.COMPLETED || status === JobStatus.FAILED || status === JobStatus.CANCELLED) {
          job.completedAt = new Date();
        }

        await this.jobsContainer.item(jobId, jobId).replace(job);
        
        // Emit progress update event (could be WebSocket, SSE, etc.)
        await this.emitProgressUpdate(job);
      }

    } catch (error) {
      console.error(`Error updating job status for ${jobId}:`, error);
    }
  }

  private async emitProgressUpdate(job: ProcessingJob): Promise<void> {
    // This would typically emit to a WebSocket connection or Server-Sent Events
    // For now, we'll just log the update
    console.log(`Job ${job.id} status update: ${job.status} (${job.progress}%)`);
    
    // In a real implementation, you might:
    // - Emit to WebSocket connection for real-time UI updates
    // - Send to SignalR hub
    // - Publish to Event Grid or Service Bus topic
    // - Update a real-time dashboard
  }

  async getJobStatus(jobId: string): Promise<ProcessingJob | null> {
    try {
      const { resource } = await this.jobsContainer.item(jobId, jobId).read();
      return resource || null;
    } catch (error) {
      if (error.code === 404) {
        return null;
      }
      throw error;
    }
  }

  async getQueueStats(): Promise<{
    activeJobs: number;
    queuedJobs: number;
    completedJobs: number;
    failedJobs: number;
    retryingJobs: number;
  }> {
    try {
      // Get queue length from Service Bus
      const queueRuntimeInfo = await this.serviceBusClient
        .createServiceBusAdministrationClient()
        .getQueueRuntimeProperties(this.config.queueName);

      // Get job status counts from Cosmos DB
      const statusCounts = await this.getJobStatusCounts();

      return {
        activeJobs: this.activeJobs.size,
        queuedJobs: queueRuntimeInfo.activeMessageCount,
        ...statusCounts
      };

    } catch (error) {
      console.error('Error getting queue stats:', error);
      return {
        activeJobs: 0,
        queuedJobs: 0,
        completedJobs: 0,
        failedJobs: 0,
        retryingJobs: 0
      };
    }
  }

  private async getJobStatusCounts(): Promise<{
    completedJobs: number;
    failedJobs: number;
    retryingJobs: number;
  }> {
    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const query = `
      SELECT 
        c.status,
        COUNT(1) as count
      FROM c 
      WHERE c.createdAt >= @oneDayAgo
      GROUP BY c.status
    `;

    const { resources } = await this.jobsContainer.items.query({
      query,
      parameters: [
        { name: '@oneDayAgo', value: oneDayAgo.toISOString() }
      ]
    }).fetchAll();

    const counts = {
      completedJobs: 0,
      failedJobs: 0,
      retryingJobs: 0
    };

    for (const result of resources) {
      switch (result.status) {
        case JobStatus.COMPLETED:
          counts.completedJobs = result.count;
          break;
        case JobStatus.FAILED:
          counts.failedJobs = result.count;
          break;
        case JobStatus.RETRYING:
          counts.retryingJobs = result.count;
          break;
      }
    }

    return counts;
  }

  async cancelJob(jobId: string): Promise<boolean> {
    try {
      // Cancel active job if running
      const timeoutHandle = this.activeJobs.get(jobId);
      if (timeoutHandle) {
        clearTimeout(timeoutHandle);
        this.activeJobs.delete(jobId);
      }

      // Update job status
      await this.updateJobStatus(jobId, JobStatus.CANCELLED, 'Job cancelled by user');

      console.log(`Job ${jobId} cancelled successfully`);
      return true;

    } catch (error) {
      console.error(`Error cancelling job ${jobId}:`, error);
      return false;
    }
  }

  async purgeOldJobs(daysOld: number = 7): Promise<number> {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysOld);

      const query = `
        SELECT c.id 
        FROM c 
        WHERE c.completedAt < @cutoffDate 
        AND c.status IN ('COMPLETED', 'FAILED', 'CANCELLED')
      `;

      const { resources } = await this.jobsContainer.items.query({
        query,
        parameters: [
          { name: '@cutoffDate', value: cutoffDate.toISOString() }
        ]
      }).fetchAll();

      let deletedCount = 0;
      const batchSize = 25;

      for (let i = 0; i < resources.length; i += batchSize) {
        const batch = resources.slice(i, i + batchSize);
        const operations = batch.map(job => ({
          operationType: 'Delete',
          id: job.id,
          partitionKey: job.id
        }));

        await this.jobsContainer.items.bulk(operations);
        deletedCount += batch.length;
      }

      console.log(`Purged ${deletedCount} old jobs`);
      return deletedCount;

    } catch (error) {
      console.error('Error purging old jobs:', error);
      return 0;
    }
  }

  async close(): Promise<void> {
    await this.stopProcessing();
    await this.sender.close();
    await this.serviceBusClient.close();
  }

  // Health check method
  async healthCheck(): Promise<{
    queueConnected: boolean;
    cosmosConnected: boolean;
    activeJobs: number;
    lastError?: string;
  }> {
    try {
      // Test Service Bus connection
      await this.serviceBusClient
        .createServiceBusAdministrationClient()
        .getQueueRuntimeProperties(this.config.queueName);

      // Test Cosmos DB connection
      await this.jobsContainer.read();

      return {
        queueConnected: true,
        cosmosConnected: true,
        activeJobs: this.activeJobs.size
      };

    } catch (error) {
      return {
        queueConnected: false,
        cosmosConnected: false,
        activeJobs: 0,
        lastError: error.message
      };
    }
  }
}