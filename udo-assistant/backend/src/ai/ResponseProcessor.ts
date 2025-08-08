/**
 * Response Processor - Process and enhance assistant responses
 */

import { 
  AssistantResponse, 
  DocumentSource, 
  FunctionCall,
  ChatMessage
} from '../types/assistant.types';
import { Logger } from '../utils/Logger';
import { MetricsCollector } from '../utils/MetricsCollector';

export class ResponseProcessor {
  private logger: Logger;
  private metricsCollector: MetricsCollector;

  constructor(logger: Logger, metricsCollector: MetricsCollector) {
    this.logger = logger;
    this.metricsCollector = metricsCollector;
  }

  /**
   * Process and enhance assistant response
   */
  async processResponse(
    rawResponse: AssistantResponse,
    context: {
      threadId: string;
      userId: string;
      municipalityId: string;
      assistantType: string;
      userQuery: string;
    }
  ): Promise<AssistantResponse> {
    try {
      this.logger.info('Processing assistant response', {
        threadId: context.threadId,
        assistantType: context.assistantType,
        responseLength: rawResponse.content.length
      });

      let processedResponse = { ...rawResponse };

      // Step 1: Enhance content formatting
      processedResponse = await this.enhanceFormatting(processedResponse, context.assistantType);

      // Step 2: Add source citations
      processedResponse = await this.addSourceCitations(processedResponse);

      // Step 3: Add follow-up suggestions
      processedResponse = await this.addFollowUpSuggestions(
        processedResponse,
        context.userQuery,
        context.assistantType
      );

      // Step 4: Validate response quality
      const qualityScore = await this.validateResponseQuality(
        processedResponse,
        context.userQuery
      );

      // Step 5: Add metadata
      processedResponse = await this.addResponseMetadata(
        processedResponse,
        qualityScore,
        context
      );

      // Step 6: Log and track metrics
      await this.trackResponseMetrics(processedResponse, context);

      this.logger.info('Response processing completed', {
        threadId: context.threadId,
        qualityScore,
        sourcesCount: processedResponse.sources.length,
        functionCallsCount: processedResponse.functionCalls.length
      });

      return processedResponse;

    } catch (error) {
      this.logger.error('Failed to process response', {
        threadId: context.threadId,
        error: error.message
      });

      // Return original response on processing error
      return rawResponse;
    }
  }

  /**
   * Generate response summary for long responses
   */
  async generateResponseSummary(response: AssistantResponse): Promise<string> {
    try {
      if (response.content.length < 500) {
        return ''; // No summary needed for short responses
      }

      // Extract key points from the response
      const keyPoints = this.extractKeyPoints(response.content);
      
      if (keyPoints.length === 0) {
        return '';
      }

      const summary = `**Key Points:**\n${keyPoints.map(point => `• ${point}`).join('\n')}`;

      this.logger.debug('Generated response summary', {
        originalLength: response.content.length,
        keyPointsCount: keyPoints.length
      });

      return summary;

    } catch (error) {
      this.logger.error('Failed to generate response summary', {
        error: error.message
      });

      return '';
    }
  }

  /**
   * Format response for specific channels (web, mobile, voice)
   */
  async formatForChannel(
    response: AssistantResponse,
    channel: 'web' | 'mobile' | 'voice' | 'api'
  ): Promise<AssistantResponse> {
    try {
      let formattedResponse = { ...response };

      switch (channel) {
        case 'web':
          formattedResponse = await this.formatForWeb(formattedResponse);
          break;
        
        case 'mobile':
          formattedResponse = await this.formatForMobile(formattedResponse);
          break;
        
        case 'voice':
          formattedResponse = await this.formatForVoice(formattedResponse);
          break;
        
        case 'api':
          formattedResponse = await this.formatForAPI(formattedResponse);
          break;
      }

      this.logger.debug('Response formatted for channel', { channel });

      return formattedResponse;

    } catch (error) {
      this.logger.error('Failed to format response for channel', {
        channel,
        error: error.message
      });

      return response;
    }
  }

  /**
   * Validate response appropriateness and safety
   */
  async validateResponseSafety(
    response: AssistantResponse,
    context: any
  ): Promise<{ isAppropriate: boolean; concerns: string[]; confidence: number }> {
    try {
      const concerns: string[] = [];
      let confidenceScore = response.confidence;

      // Check for potentially inappropriate content
      const inappropriatePatterns = [
        /legal advice/i,
        /personal information/i,
        /unofficial interpretation/i,
        /not authorized/i
      ];

      for (const pattern of inappropriatePatterns) {
        if (pattern.test(response.content)) {
          concerns.push(`Response may contain inappropriate content: ${pattern.source}`);
          confidenceScore -= 0.2;
        }
      }

      // Check if response is too vague
      const vagueIndicators = ['maybe', 'might be', 'possibly', 'it depends', 'unclear'];
      const vagueCount = vagueIndicators.filter(indicator => 
        response.content.toLowerCase().includes(indicator)
      ).length;

      if (vagueCount > 2) {
        concerns.push('Response appears too vague or uncertain');
        confidenceScore -= 0.1;
      }

      // Check if sources are provided for factual claims
      if (this.containsFactualClaims(response.content) && response.sources.length === 0) {
        concerns.push('Response makes factual claims without source citations');
        confidenceScore -= 0.3;
      }

      const isAppropriate = concerns.length === 0;

      return {
        isAppropriate,
        concerns,
        confidence: Math.max(0, confidenceScore)
      };

    } catch (error) {
      this.logger.error('Failed to validate response safety', {
        error: error.message
      });

      return {
        isAppropriate: true,
        concerns: [],
        confidence: response.confidence
      };
    }
  }

  /**
   * Generate alternative response suggestions
   */
  async generateAlternativeResponses(
    originalResponse: AssistantResponse,
    userQuery: string,
    assistantType: string,
    count: number = 2
  ): Promise<string[]> {
    try {
      const alternatives: string[] = [];

      // Generate different response styles
      if (assistantType === 'citizen') {
        // Simpler alternative
        alternatives.push(this.simplifyResponse(originalResponse.content));
        
        // Step-by-step alternative
        alternatives.push(this.createStepByStepResponse(originalResponse.content, userQuery));
      }

      if (assistantType === 'professional') {
        // More detailed alternative
        alternatives.push(this.expandResponse(originalResponse.content));
        
        // Technical alternative with code references
        alternatives.push(this.addTechnicalDetails(originalResponse.content));
      }

      return alternatives.slice(0, count);

    } catch (error) {
      this.logger.error('Failed to generate alternative responses', {
        error: error.message
      });

      return [];
    }
  }

  /**
   * Enhance content formatting based on assistant type
   */
  private async enhanceFormatting(
    response: AssistantResponse,
    assistantType: string
  ): Promise<AssistantResponse> {
    let enhancedContent = response.content;

    // Add appropriate formatting based on assistant type
    switch (assistantType) {
      case 'citizen':
        enhancedContent = this.formatForCitizen(enhancedContent);
        break;
      
      case 'professional':
        enhancedContent = this.formatForProfessional(enhancedContent);
        break;
      
      case 'staff':
        enhancedContent = this.formatForStaff(enhancedContent);
        break;
      
      case 'developer':
        enhancedContent = this.formatForDeveloper(enhancedContent);
        break;
    }

    return { ...response, content: enhancedContent };
  }

  /**
   * Add source citations to response
   */
  private async addSourceCitations(response: AssistantResponse): Promise<AssistantResponse> {
    if (response.sources.length === 0) {
      return response;
    }

    let contentWithCitations = response.content;

    // Add inline citations
    response.sources.forEach((source, index) => {
      const citationNumber = index + 1;
      const citationMark = `[${citationNumber}]`;
      
      // Try to find the best place to insert citation
      const excerpt = source.excerpt.substring(0, 50);
      if (contentWithCitations.includes(excerpt)) {
        contentWithCitations = contentWithCitations.replace(
          excerpt,
          `${excerpt}${citationMark}`
        );
      }
    });

    // Add source list at the end
    contentWithCitations += '\n\n**Sources:**\n';
    response.sources.forEach((source, index) => {
      const citationNumber = index + 1;
      contentWithCitations += `[${citationNumber}] ${source.title}`;
      if (source.section) {
        contentWithCitations += ` - ${source.section}`;
      }
      if (source.page) {
        contentWithCitations += ` (Page ${source.page})`;
      }
      contentWithCitations += '\n';
    });

    return { ...response, content: contentWithCitations };
  }

  /**
   * Add follow-up suggestions
   */
  private async addFollowUpSuggestions(
    response: AssistantResponse,
    userQuery: string,
    assistantType: string
  ): Promise<AssistantResponse> {
    const suggestions = this.generateFollowUpSuggestions(userQuery, assistantType, response.sources);
    
    if (suggestions.length > 0) {
      let enhancedContent = response.content;
      enhancedContent += '\n\n**You might also want to ask about:**\n';
      suggestions.forEach(suggestion => {
        enhancedContent += `• ${suggestion}\n`;
      });
      
      return { ...response, content: enhancedContent };
    }

    return response;
  }

  /**
   * Validate response quality
   */
  private async validateResponseQuality(
    response: AssistantResponse,
    userQuery: string
  ): Promise<number> {
    let qualityScore = 0.5; // Base score

    // Length appropriateness (not too short, not too long)
    const length = response.content.length;
    if (length >= 100 && length <= 2000) {
      qualityScore += 0.2;
    }

    // Source backing
    if (response.sources.length > 0) {
      qualityScore += 0.2;
    }

    // Function call utilization
    if (response.functionCalls.length > 0) {
      qualityScore += 0.1;
    }

    // Response relevance (simple keyword matching)
    const queryWords = userQuery.toLowerCase().split(' ');
    const responseWords = response.content.toLowerCase();
    const relevantWords = queryWords.filter(word => 
      word.length > 3 && responseWords.includes(word)
    );
    
    if (relevantWords.length > 0) {
      qualityScore += Math.min(0.2, relevantWords.length * 0.05);
    }

    return Math.min(1.0, qualityScore);
  }

  /**
   * Add response metadata
   */
  private async addResponseMetadata(
    response: AssistantResponse,
    qualityScore: number,
    context: any
  ): Promise<AssistantResponse> {
    const metadata = {
      qualityScore,
      processingTimestamp: new Date(),
      assistantType: context.assistantType,
      municipalityId: context.municipalityId,
      threadId: context.threadId,
      version: '1.0.0'
    };

    // Add metadata to response (this would be stored but not necessarily shown to user)
    return {
      ...response,
      metadata
    } as any;
  }

  /**
   * Track response metrics
   */
  private async trackResponseMetrics(
    response: AssistantResponse,
    context: any
  ): Promise<void> {
    this.metricsCollector.recordMetric('response_processed', {
      threadId: context.threadId,
      assistantType: context.assistantType,
      responseLength: response.content.length,
      sourcesCount: response.sources.length,
      functionCallsCount: response.functionCalls.length,
      responseTime: response.responseTime,
      confidence: response.confidence
    });
  }

  /**
   * Format content for different assistant types
   */
  private formatForCitizen(content: string): string {
    // Add clear headings and bullet points for citizen-friendly format
    return content
      .replace(/(\d+\.\s)/g, '\n**$1**') // Make numbered lists bold
      .replace(/Important:/gi, '\n**📌 Important:**') // Add icons for emphasis
      .replace(/Note:/gi, '\n**📝 Note:**');
  }

  private formatForProfessional(content: string): string {
    // Add code references and technical formatting
    return content
      .replace(/Section (\d+[\.\d]*)/gi, '**Section $1**') // Bold section references
      .replace(/Ordinance (\d+)/gi, '**Ordinance $1**') // Bold ordinance references
      .replace(/Code (\d+[\.\d]*)/gi, '**Code $1**'); // Bold code references
  }

  private formatForStaff(content: string): string {
    // Add administrative context and procedure formatting
    return content
      .replace(/Policy:/gi, '\n**🏛️ Policy:**')
      .replace(/Procedure:/gi, '\n**📋 Procedure:**')
      .replace(/Department:/gi, '\n**🏢 Department:**');
  }

  private formatForDeveloper(content: string): string {
    // Add development-focused formatting
    return content
      .replace(/Zoning:/gi, '\n**🗺️ Zoning:**')
      .replace(/Requirements:/gi, '\n**✅ Requirements:**')
      .replace(/Timeline:/gi, '\n**⏱️ Timeline:**');
  }

  /**
   * Format responses for different channels
   */
  private async formatForWeb(response: AssistantResponse): Promise<AssistantResponse> {
    // Web formatting with HTML-like markdown
    let webContent = response.content
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>') // Bold text
      .replace(/\*(.*?)\*/g, '<em>$1</em>') // Italic text
      .replace(/^• /gm, '<li>') // List items
      .replace(/\n\n/g, '</p><p>'); // Paragraphs

    return { ...response, content: `<p>${webContent}</p>` };
  }

  private async formatForMobile(response: AssistantResponse): Promise<AssistantResponse> {
    // Mobile formatting - shorter paragraphs, clearer structure
    let mobileContent = response.content
      .replace(/([.!?])\s+/g, '$1\n\n') // Break into smaller chunks
      .replace(/(\d+\.)/g, '\n$1') // New line before numbered items
      .substring(0, 1000); // Limit length for mobile

    if (response.content.length > 1000) {
      mobileContent += '\n\n[Tap to see full response]';
    }

    return { ...response, content: mobileContent };
  }

  private async formatForVoice(response: AssistantResponse): Promise<AssistantResponse> {
    // Voice formatting - remove formatting, simplify language
    let voiceContent = response.content
      .replace(/\*\*(.*?)\*\*/g, '$1') // Remove bold formatting
      .replace(/\*(.*?)\*/g, '$1') // Remove italic formatting
      .replace(/[#\[\]()]/g, '') // Remove special characters
      .replace(/\n+/g, '. ') // Replace line breaks with periods
      .replace(/\s+/g, ' '); // Normalize whitespace

    return { ...response, content: voiceContent };
  }

  private async formatForAPI(response: AssistantResponse): Promise<AssistantResponse> {
    // API formatting - structured data
    return {
      ...response,
      content: response.content, // Keep original content
      structured: {
        summary: this.extractKeyPoints(response.content).slice(0, 3),
        keyInformation: this.extractKeyInformation(response.content),
        actionItems: this.extractActionItems(response.content)
      }
    } as any;
  }

  /**
   * Helper methods for content analysis
   */
  private extractKeyPoints(content: string): string[] {
    const sentences = content.split(/[.!?]+/);
    const keyPoints = sentences
      .filter(sentence => sentence.length > 20 && sentence.length < 150)
      .filter(sentence => 
        /important|required|must|need|should|regulation|ordinance|code/i.test(sentence)
      )
      .map(sentence => sentence.trim())
      .slice(0, 5);

    return keyPoints;
  }

  private containsFactualClaims(content: string): boolean {
    const factualPatterns = [
      /according to/i,
      /the law states/i,
      /regulation requires/i,
      /code specifies/i,
      /ordinance \d+/i,
      /section \d+/i
    ];

    return factualPatterns.some(pattern => pattern.test(content));
  }

  private generateFollowUpSuggestions(
    userQuery: string,
    assistantType: string,
    sources: DocumentSource[]
  ): string[] {
    const suggestions: string[] = [];
    const queryLower = userQuery.toLowerCase();

    if (queryLower.includes('permit')) {
      suggestions.push('What documents do I need for this permit application?');
      suggestions.push('How long does the permit review process take?');
      suggestions.push('What are the fees associated with this permit?');
    }

    if (queryLower.includes('zoning')) {
      suggestions.push('What are the setback requirements for my property?');
      suggestions.push('Can I request a zoning variance?');
      suggestions.push('What uses are permitted in this zoning district?');
    }

    if (queryLower.includes('building')) {
      suggestions.push('Do I need an inspection for this project?');
      suggestions.push('What building codes apply to my project?');
      suggestions.push('How do I schedule a building inspection?');
    }

    // Add source-specific suggestions
    sources.forEach(source => {
      if (source.title.includes('Meeting')) {
        suggestions.push('When is the next city council meeting?');
      }
      if (source.title.includes('Code')) {
        suggestions.push('Are there any recent updates to this code?');
      }
    });

    return suggestions.slice(0, 3); // Limit to 3 suggestions
  }

  private simplifyResponse(content: string): string {
    // Simplify language for citizen audience
    return content
      .replace(/pursuant to/gi, 'according to')
      .replace(/aforementioned/gi, 'mentioned above')
      .replace(/heretofore/gi, 'before this')
      .replace(/whereas/gi, 'while');
  }

  private createStepByStepResponse(content: string, userQuery: string): string {
    // Convert response to step-by-step format
    const sentences = content.split(/[.!?]+/);
    const steps = sentences
      .filter(sentence => sentence.trim().length > 20)
      .slice(0, 5)
      .map((sentence, index) => `**Step ${index + 1}:** ${sentence.trim()}.`);

    return `Here's a step-by-step approach:\n\n${steps.join('\n\n')}`;
  }

  private expandResponse(content: string): string {
    // Add more technical details (placeholder implementation)
    return content + '\n\n**Additional Technical Considerations:**\nConsult with relevant departments for specific requirements and current interpretations.';
  }

  private addTechnicalDetails(content: string): string {
    // Add code references and technical context
    return content + '\n\n**Code References:**\nRefer to the specific sections mentioned above for detailed requirements and compliance standards.';
  }

  private extractKeyInformation(content: string): any {
    return {
      requirements: this.extractRequirements(content),
      deadlines: this.extractDeadlines(content),
      contacts: this.extractContacts(content)
    };
  }

  private extractActionItems(content: string): string[] {
    const actionPatterns = [
      /you must/gi,
      /you need to/gi,
      /required to/gi,
      /should submit/gi,
      /contact/gi
    ];

    const sentences = content.split(/[.!?]+/);
    return sentences
      .filter(sentence => 
        actionPatterns.some(pattern => pattern.test(sentence))
      )
      .map(sentence => sentence.trim())
      .slice(0, 5);
  }

  private extractRequirements(content: string): string[] {
    const sentences = content.split(/[.!?]+/);
    return sentences
      .filter(sentence => /required|must|need|shall/i.test(sentence))
      .map(sentence => sentence.trim())
      .slice(0, 3);
  }

  private extractDeadlines(content: string): string[] {
    const sentences = content.split(/[.!?]+/);
    return sentences
      .filter(sentence => /deadline|within|by|before|after/i.test(sentence))
      .map(sentence => sentence.trim())
      .slice(0, 2);
  }

  private extractContacts(content: string): string[] {
    const sentences = content.split(/[.!?]+/);
    return sentences
      .filter(sentence => /contact|call|email|office|department/i.test(sentence))
      .map(sentence => sentence.trim())
      .slice(0, 2);
  }
}