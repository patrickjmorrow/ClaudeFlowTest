import OpenAI from 'openai';
import { config } from '@/config';
import { AssistantConfiguration, AssistantTool } from '@/models';
import { logger } from '@/utils/logger';
import { OpenAIError, ServiceUnavailableError } from '@/utils/errors';

export class OpenAIAssistantService {
  private openai: OpenAI;

  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY!,
      baseURL: config.openai.baseUrl
    });
  }

  /**
   * Create a new OpenAI Assistant
   */
  async createAssistant(configuration: AssistantConfiguration): Promise<OpenAI.Beta.Assistants.Assistant> {
    try {
      const assistant = await this.openai.beta.assistants.create({
        name: configuration.name,
        description: configuration.description,
        instructions: configuration.instructions,
        model: configuration.model,
        tools: configuration.tools.map(tool => this.mapTool(tool)),
        file_ids: configuration.fileIds || [],
        metadata: configuration.metadata || {}
      });

      logger.info('OpenAI Assistant created', { 
        assistantId: assistant.id, 
        name: assistant.name 
      });

      return assistant;
      
    } catch (error: any) {
      logger.error('Failed to create OpenAI Assistant', error);
      
      if (error?.status >= 500) {
        throw new ServiceUnavailableError('OpenAI API');
      }
      
      throw new OpenAIError(error?.message || 'Failed to create assistant', error);
    }
  }

  /**
   * Update an existing OpenAI Assistant
   */
  async updateAssistant(
    assistantId: string, 
    updates: Partial<AssistantConfiguration>
  ): Promise<OpenAI.Beta.Assistants.Assistant> {
    try {
      const updateData: any = {};
      
      if (updates.name) updateData.name = updates.name;
      if (updates.description) updateData.description = updates.description;
      if (updates.instructions) updateData.instructions = updates.instructions;
      if (updates.model) updateData.model = updates.model;
      if (updates.tools) updateData.tools = updates.tools.map(tool => this.mapTool(tool));
      if (updates.fileIds) updateData.file_ids = updates.fileIds;
      if (updates.metadata) updateData.metadata = updates.metadata;

      const assistant = await this.openai.beta.assistants.update(assistantId, updateData);

      logger.info('OpenAI Assistant updated', { 
        assistantId: assistant.id, 
        name: assistant.name 
      });

      return assistant;
      
    } catch (error: any) {
      logger.error('Failed to update OpenAI Assistant', error, { assistantId });
      
      if (error?.status === 404) {
        throw new OpenAIError('Assistant not found', error);
      }
      
      if (error?.status >= 500) {
        throw new ServiceUnavailableError('OpenAI API');
      }
      
      throw new OpenAIError(error?.message || 'Failed to update assistant', error);
    }
  }

  /**
   * Get an OpenAI Assistant by ID
   */
  async getAssistant(assistantId: string): Promise<OpenAI.Beta.Assistants.Assistant> {
    try {
      const assistant = await this.openai.beta.assistants.retrieve(assistantId);
      return assistant;
      
    } catch (error: any) {
      logger.error('Failed to get OpenAI Assistant', error, { assistantId });
      
      if (error?.status === 404) {
        throw new OpenAIError('Assistant not found', error);
      }
      
      if (error?.status >= 500) {
        throw new ServiceUnavailableError('OpenAI API');
      }
      
      throw new OpenAIError(error?.message || 'Failed to retrieve assistant', error);
    }
  }

  /**
   * Delete an OpenAI Assistant
   */
  async deleteAssistant(assistantId: string): Promise<void> {
    try {
      await this.openai.beta.assistants.del(assistantId);
      
      logger.info('OpenAI Assistant deleted', { assistantId });
      
    } catch (error: any) {
      logger.error('Failed to delete OpenAI Assistant', error, { assistantId });
      
      if (error?.status === 404) {
        // Assistant already deleted or doesn't exist
        logger.warn('Attempted to delete non-existent assistant', { assistantId });
        return;
      }
      
      if (error?.status >= 500) {
        throw new ServiceUnavailableError('OpenAI API');
      }
      
      throw new OpenAIError(error?.message || 'Failed to delete assistant', error);
    }
  }

  /**
   * List assistants with pagination
   */
  async listAssistants(
    limit: number = 20,
    order: 'asc' | 'desc' = 'desc',
    after?: string,
    before?: string
  ): Promise<{
    assistants: OpenAI.Beta.Assistants.Assistant[];
    hasMore: boolean;
    firstId?: string;
    lastId?: string;
  }> {
    try {
      const response = await this.openai.beta.assistants.list({
        limit,
        order,
        after,
        before
      });

      return {
        assistants: response.data,
        hasMore: response.has_more,
        firstId: response.first_id,
        lastId: response.last_id
      };
      
    } catch (error: any) {
      logger.error('Failed to list OpenAI Assistants', error);
      
      if (error?.status >= 500) {
        throw new ServiceUnavailableError('OpenAI API');
      }
      
      throw new OpenAIError(error?.message || 'Failed to list assistants', error);
    }
  }

  /**
   * Upload a file for use with assistants
   */
  async uploadFile(
    fileContent: Buffer,
    filename: string,
    purpose: 'assistants' = 'assistants'
  ): Promise<OpenAI.Files.FileObject> {
    try {
      const file = new File([fileContent], filename);
      
      const uploadedFile = await this.openai.files.create({
        file: file,
        purpose: purpose
      });

      logger.info('File uploaded to OpenAI', { 
        fileId: uploadedFile.id, 
        filename: uploadedFile.filename 
      });

      return uploadedFile;
      
    } catch (error: any) {
      logger.error('Failed to upload file to OpenAI', error, { filename });
      
      if (error?.status >= 500) {
        throw new ServiceUnavailableError('OpenAI API');
      }
      
      throw new OpenAIError(error?.message || 'Failed to upload file', error);
    }
  }

  /**
   * Delete a file from OpenAI
   */
  async deleteFile(fileId: string): Promise<void> {
    try {
      await this.openai.files.del(fileId);
      
      logger.info('File deleted from OpenAI', { fileId });
      
    } catch (error: any) {
      logger.error('Failed to delete file from OpenAI', error, { fileId });
      
      if (error?.status === 404) {
        logger.warn('Attempted to delete non-existent file', { fileId });
        return;
      }
      
      if (error?.status >= 500) {
        throw new ServiceUnavailableError('OpenAI API');
      }
      
      throw new OpenAIError(error?.message || 'Failed to delete file', error);
    }
  }

  /**
   * Attach files to an assistant
   */
  async attachFilesToAssistant(assistantId: string, fileIds: string[]): Promise<OpenAI.Beta.Assistants.Assistant> {
    try {
      const assistant = await this.getAssistant(assistantId);
      const currentFileIds = assistant.file_ids || [];
      const updatedFileIds = [...new Set([...currentFileIds, ...fileIds])];

      return await this.updateAssistant(assistantId, {
        fileIds: updatedFileIds
      } as any);
      
    } catch (error) {
      logger.error('Failed to attach files to assistant', error, { assistantId, fileIds });
      throw error;
    }
  }

  /**
   * Remove files from an assistant
   */
  async removeFilesFromAssistant(assistantId: string, fileIds: string[]): Promise<OpenAI.Beta.Assistants.Assistant> {
    try {
      const assistant = await this.getAssistant(assistantId);
      const currentFileIds = assistant.file_ids || [];
      const updatedFileIds = currentFileIds.filter(id => !fileIds.includes(id));

      return await this.updateAssistant(assistantId, {
        fileIds: updatedFileIds
      } as any);
      
    } catch (error) {
      logger.error('Failed to remove files from assistant', error, { assistantId, fileIds });
      throw error;
    }
  }

  /**
   * Create a thread for conversation
   */
  async createThread(metadata?: Record<string, string>): Promise<OpenAI.Beta.Threads.Thread> {
    try {
      const thread = await this.openai.beta.threads.create({
        metadata: metadata || {}
      });

      logger.info('OpenAI Thread created', { threadId: thread.id });

      return thread;
      
    } catch (error: any) {
      logger.error('Failed to create OpenAI Thread', error);
      
      if (error?.status >= 500) {
        throw new ServiceUnavailableError('OpenAI API');
      }
      
      throw new OpenAIError(error?.message || 'Failed to create thread', error);
    }
  }

  /**
   * Add a message to a thread
   */
  async addMessage(
    threadId: string,
    content: string,
    role: 'user' | 'assistant' = 'user',
    fileIds?: string[]
  ): Promise<OpenAI.Beta.Threads.Messages.ThreadMessage> {
    try {
      const message = await this.openai.beta.threads.messages.create(threadId, {
        role,
        content,
        file_ids: fileIds || []
      });

      return message;
      
    } catch (error: any) {
      logger.error('Failed to add message to thread', error, { threadId });
      
      if (error?.status >= 500) {
        throw new ServiceUnavailableError('OpenAI API');
      }
      
      throw new OpenAIError(error?.message || 'Failed to add message', error);
    }
  }

  /**
   * Run an assistant on a thread
   */
  async runAssistant(
    threadId: string,
    assistantId: string,
    instructions?: string
  ): Promise<OpenAI.Beta.Threads.Runs.Run> {
    try {
      const run = await this.openai.beta.threads.runs.create(threadId, {
        assistant_id: assistantId,
        instructions
      });

      return run;
      
    } catch (error: any) {
      logger.error('Failed to run assistant', error, { threadId, assistantId });
      
      if (error?.status >= 500) {
        throw new ServiceUnavailableError('OpenAI API');
      }
      
      throw new OpenAIError(error?.message || 'Failed to run assistant', error);
    }
  }

  /**
   * Wait for run completion
   */
  async waitForRunCompletion(
    threadId: string,
    runId: string,
    maxWaitTime: number = 60000,
    pollInterval: number = 1000
  ): Promise<OpenAI.Beta.Threads.Runs.Run> {
    const startTime = Date.now();
    
    while (Date.now() - startTime < maxWaitTime) {
      try {
        const run = await this.openai.beta.threads.runs.retrieve(threadId, runId);
        
        if (['completed', 'failed', 'cancelled', 'expired'].includes(run.status)) {
          return run;
        }
        
        await new Promise(resolve => setTimeout(resolve, pollInterval));
      } catch (error: any) {
        logger.error('Error checking run status', error, { threadId, runId });
        throw new OpenAIError('Failed to check run status', error);
      }
    }
    
    throw new OpenAIError('Run timeout exceeded');
  }

  /**
   * Get messages from a thread
   */
  async getMessages(
    threadId: string,
    limit: number = 20,
    order: 'asc' | 'desc' = 'desc'
  ): Promise<OpenAI.Beta.Threads.Messages.ThreadMessage[]> {
    try {
      const response = await this.openai.beta.threads.messages.list(threadId, {
        limit,
        order
      });

      return response.data;
      
    } catch (error: any) {
      logger.error('Failed to get thread messages', error, { threadId });
      
      if (error?.status >= 500) {
        throw new ServiceUnavailableError('OpenAI API');
      }
      
      throw new OpenAIError(error?.message || 'Failed to get messages', error);
    }
  }

  /**
   * Delete a thread
   */
  async deleteThread(threadId: string): Promise<void> {
    try {
      await this.openai.beta.threads.del(threadId);
      
      logger.info('OpenAI Thread deleted', { threadId });
      
    } catch (error: any) {
      logger.error('Failed to delete OpenAI Thread', error, { threadId });
      
      if (error?.status === 404) {
        logger.warn('Attempted to delete non-existent thread', { threadId });
        return;
      }
      
      if (error?.status >= 500) {
        throw new ServiceUnavailableError('OpenAI API');
      }
      
      throw new OpenAIError(error?.message || 'Failed to delete thread', error);
    }
  }

  /**
   * Map internal tool format to OpenAI format
   */
  private mapTool(tool: AssistantTool): any {
    switch (tool.type) {
      case 'code_interpreter':
        return { type: 'code_interpreter' };
      case 'retrieval':
        return { type: 'retrieval' };
      case 'function':
        return {
          type: 'function',
          function: tool.function
        };
      default:
        throw new Error(`Unsupported tool type: ${tool.type}`);
    }
  }

  /**
   * Generate embeddings for text
   */
  async generateEmbeddings(text: string, model?: string): Promise<number[]> {
    try {
      const response = await this.openai.embeddings.create({
        input: text,
        model: model || config.openai.embeddingModel
      });

      return response.data[0].embedding;
      
    } catch (error: any) {
      logger.error('Failed to generate embeddings', error);
      
      if (error?.status >= 500) {
        throw new ServiceUnavailableError('OpenAI API');
      }
      
      throw new OpenAIError(error?.message || 'Failed to generate embeddings', error);
    }
  }
}