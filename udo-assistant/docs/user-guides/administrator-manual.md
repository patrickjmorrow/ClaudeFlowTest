# Administrator Manual

Comprehensive guide for administrators managing the UDO Assistant system.

## Table of Contents

1. [Overview](#overview)
2. [System Administration](#system-administration)
3. [Municipality Management](#municipality-management)
4. [Document Management](#document-management)
5. [User Request Approval](#user-request-approval)
6. [System Monitoring](#system-monitoring)
7. [Configuration Management](#configuration-management)
8. [Troubleshooting](#troubleshooting)

## Overview

The UDO Assistant Administrator Panel provides comprehensive tools for:

- **Municipality Management**: CRUD operations for municipality data
- **Document Processing**: Upload, approval, and indexing workflows
- **User Request Management**: Review and approve citizen requests
- **System Monitoring**: Real-time system health and performance metrics
- **Configuration**: OpenAI assistant settings and system parameters

### Access Requirements

- **Role**: Administrator or Manager
- **Authentication**: Azure AD or configured identity provider
- **Permissions**: Full system access with audit logging

## System Administration

### Dashboard Overview

The main dashboard provides:

```
┌─────────────────┬─────────────────┬─────────────────┐
│ Municipalities  │ Documents       │ Pending Requests│
│ Total: 1,247    │ Approved: 3,892 │ High Priority: 8│
│ Active: 1,198   │ Pending: 23     │ Medium: 15      │
│ Setup Required: │ Processing: 12  │ Low: 42         │
│ 49              │                 │                 │
└─────────────────┴─────────────────┴─────────────────┘
```

### Key Metrics Displayed

- **System Health**: API response time, error rates, uptime
- **Processing Queue**: Document processing status and queue depth
- **User Activity**: Active sessions, request volume, peak usage times
- **Resource Utilization**: Database RU consumption, storage usage, search queries

## Municipality Management

### Adding New Municipalities

1. **Navigate to Municipality Management**
   - Click "Municipalities" in the main navigation
   - Click "Add New Municipality" button

2. **Basic Information**
   ```
   Municipality Name: [Enter full official name]
   State: [Select from dropdown]
   Population: [Enter current population]
   County: [Optional - enter county name]
   ```

3. **Geographic Information**
   ```
   Latitude: [Decimal degrees]
   Longitude: [Decimal degrees]
   Timezone: [Auto-populated based on coordinates]
   Area (sq mi): [Optional - municipal area]
   ```

4. **Contact Information**
   ```
   Primary Contact: [Contact person name]
   Title: [Contact person title]
   Email: [Official municipality email]
   Phone: [Main contact number]
   Website: [Official website URL]
   Address: [Municipal office address]
   ```

5. **Government Structure**
   ```
   Government Type: [Mayor-Council, Council-Manager, etc.]
   Mayor/Manager: [Current leader name]
   Council Members: [Number of council members]
   Election Cycle: [Election frequency]
   ```

6. **Assistant Configuration**
   - **Auto-generate**: System creates OpenAI assistant automatically
   - **Custom Instructions**: Modify default assistant behavior
   - **Model Selection**: Choose GPT model (GPT-4 recommended)
   - **Temperature**: Set response creativity (0.0-1.0)

### Editing Municipality Information

1. **Find Municipality**
   - Use search bar or filter by state
   - Click on municipality name or ID

2. **Edit Information**
   - All fields are editable except system-generated IDs
   - Changes are tracked with audit log
   - Assistant configuration updates automatically

3. **Status Management**
   ```
   Status Options:
   - Setup Pending: Initial setup not complete
   - Active: Fully operational
   - Inactive: Temporarily disabled
   - Suspended: Administrative hold
   - Archived: No longer active, historical data retained
   ```

### Bulk Operations

1. **Import from CSV**
   ```csv
   name,state,population,latitude,longitude,email
   "Springfield","IL",116250,39.7817,-89.6501,"admin@springfield.il.gov"
   "Franklin","TN",68886,35.9251,-86.8689,"info@franklintn.gov"
   ```

2. **Export Data**
   - Select municipalities using checkboxes
   - Choose export format (CSV, Excel, JSON)
   - Include/exclude sensitive information

3. **Batch Updates**
   - Update multiple municipalities simultaneously
   - Common operations: status changes, contact updates
   - Confirmation required for bulk changes

## Document Management

### Document Upload Process

1. **Select Municipality**
   - Choose target municipality from dropdown
   - System validates municipality is active

2. **Document Classification**
   ```
   Category:
   - UDO (Unified Development Ordinance)
   - Design Manual
   - Zoning Ordinance
   - Building Code
   - Subdivision Regulations
   - Other
   
   Document Type:
   - Primary Document
   - Amendment
   - Supplement
   - Historical Version
   ```

3. **File Upload**
   - **Supported Formats**: PDF, DOC, DOCX, TXT, JPG, PNG, TIFF
   - **Size Limits**: 50MB per file, 500MB total per batch
   - **Drag & Drop**: Multiple file upload support
   - **Progress Tracking**: Real-time upload progress

4. **Metadata Entry**
   ```
   Title: [Document title]
   Version: [Version number if applicable]
   Effective Date: [When document becomes active]
   Description: [Brief description of contents]
   Keywords: [Comma-separated search terms]
   Language: [Document language, default English]
   ```

5. **Review and Submit**
   - Preview extracted text
   - Verify metadata accuracy
   - Submit for processing queue

### Document Approval Workflow

1. **Pending Review Queue**
   ```
   Document Status Pipeline:
   Uploaded → Text Extraction → Pending Review → Approved → Indexed
   ```

2. **Review Process**
   - **Content Validation**: Verify extracted text accuracy
   - **Metadata Check**: Confirm classification and keywords
   - **Quality Assessment**: Check document completeness
   - **Compliance Verification**: Ensure meets system standards

3. **Approval Actions**
   ```
   Actions Available:
   - Approve: Move to indexing queue
   - Request Changes: Return with feedback
   - Reject: Remove from system with reason
   - Hold: Temporarily suspend processing
   ```

4. **Batch Approval**
   - Select multiple documents
   - Apply same action to all selected
   - Confirmation dialog for safety

### Document Version Management

1. **Version Control**
   - Automatic version tracking
   - Previous versions remain accessible
   - Clear version comparison tools

2. **Superseding Documents**
   - Mark new version as replacement
   - Automatic archiving of old versions
   - Redirect search results to latest version

3. **Historical Access**
   - View all document versions
   - Access timestamps and change logs
   - Download previous versions

## User Request Approval

### Request Types

1. **New Municipality Requests**
   - Citizens requesting addition of their municipality
   - Requires verification of municipality legitimacy
   - Contact validation with municipal offices

2. **Document Addition Requests**
   - Users suggesting documents to add
   - May include user-provided documents
   - Requires content review and approval

3. **System Access Requests**
   - Requests for elevated permissions
   - Municipal staff requesting editor access
   - Requires identity verification

### Request Review Process

1. **Request Queue Management**
   ```
   Priority Levels:
   - Critical: System issues, security concerns
   - High: New municipality requests, urgent documents
   - Medium: Document additions, minor updates
   - Low: Feature requests, general inquiries
   ```

2. **Request Details Review**
   - **Requester Information**: Name, email, organization
   - **Request Details**: Specific request information
   - **Supporting Documents**: Any attached files
   - **Municipality Context**: Related municipality information

3. **Verification Process**
   - **Identity Verification**: Confirm requester legitimacy
   - **Municipal Verification**: Contact municipality directly
   - **Document Validation**: Verify authenticity of submitted documents
   - **Compliance Check**: Ensure request meets system criteria

4. **Approval Workflow**
   ```
   Approval Steps:
   1. Initial Review: Triage and assign priority
   2. Investigation: Verify details and contacts
   3. Decision: Approve, request more info, or deny
   4. Action: Implement approved requests
   5. Notification: Inform requester of decision
   ```

### Automated Approval Rules

1. **Auto-Approval Criteria**
   - Requests from verified municipal domains
   - Low-risk document additions
   - Routine updates from known contacts

2. **Auto-Rejection Criteria**
   - Obvious spam or inappropriate content
   - Duplicate requests within short timeframe
   - Requests from blocked domains or users

## System Monitoring

### Real-Time Dashboard

1. **System Health Indicators**
   ```
   ┌─ API Performance ──────────────────┐
   │ Response Time: 245ms (Good)        │
   │ Error Rate: 0.2% (Excellent)       │
   │ Uptime: 99.97% (30 days)          │
   └────────────────────────────────────┘
   
   ┌─ Database Performance ─────────────┐
   │ RU Consumption: 340/1000 (34%)    │
   │ Query Performance: 15ms avg        │
   │ Connection Pool: 8/20 active      │
   └────────────────────────────────────┘
   ```

2. **Processing Queues**
   - **Document Processing**: Current queue depth and processing times
   - **Search Indexing**: Pending indexing operations
   - **Background Jobs**: Maintenance and optimization tasks

3. **User Activity**
   - **Active Sessions**: Current user count and activity
   - **Request Volume**: API calls per minute/hour
   - **Popular Searches**: Most frequent search terms

### Alert Management

1. **Alert Categories**
   ```
   Critical Alerts:
   - System downtime
   - Database connectivity issues
   - Authentication failures
   
   Warning Alerts:
   - High response times (>2s)
   - Elevated error rates (>5%)
   - Queue backlogs
   
   Informational:
   - High usage periods
   - Completed maintenance
   - Usage milestones
   ```

2. **Alert Configuration**
   - Set custom thresholds
   - Choose notification channels (email, SMS, Slack)
   - Configure alert escalation rules

3. **Alert Response**
   - Acknowledge alerts to prevent spam
   - Add resolution notes
   - Link to incident reports

## Configuration Management

### OpenAI Assistant Configuration

1. **Global Settings**
   ```
   Default Model: gpt-4
   Temperature: 0.7
   Max Tokens: 1500
   Top P: 1.0
   Frequency Penalty: 0.0
   Presence Penalty: 0.0
   ```

2. **Municipality-Specific Overrides**
   - Custom instructions per municipality
   - Specialized knowledge base integration
   - Local terminology and preferences

3. **Function Calling Configuration**
   - Enable/disable specific functions
   - Configure function parameters
   - Set function timeout limits

### Search Configuration

1. **Index Management**
   - **Semantic Search**: Enable/disable semantic search features
   - **Field Weights**: Adjust importance of different document fields
   - **Facet Configuration**: Configure available search filters

2. **Performance Tuning**
   - **Query Timeout**: Maximum search query execution time
   - **Result Limits**: Maximum results per search
   - **Caching**: Enable/disable result caching

### System Parameters

1. **Upload Limits**
   ```
   File Size Limits:
   - Individual File: 50MB
   - Batch Upload: 500MB
   - Daily Limit per User: 2GB
   ```

2. **Processing Timeouts**
   ```
   Timeout Settings:
   - Document Processing: 10 minutes
   - Text Extraction: 5 minutes
   - Search Indexing: 15 minutes
   ```

3. **Rate Limiting**
   ```
   Rate Limits:
   - API Requests: 100/minute per user
   - Search Queries: 50/minute per user
   - Document Uploads: 10/hour per user
   ```

## Troubleshooting

### Common Issues

#### 1. Document Processing Failures

**Symptoms:**
- Documents stuck in processing queue
- Text extraction errors
- Indexing failures

**Troubleshooting Steps:**
```bash
1. Check document format and size
2. Verify storage account connectivity
3. Review processing logs in Application Insights
4. Restart document processing service if needed
5. Manually reprocess failed documents
```

**Resolution:**
- Supported formats only (PDF, DOC, DOCX, TXT, images)
- File size under limits
- Valid, non-corrupted files

#### 2. Search Index Issues

**Symptoms:**
- Search results missing recent documents
- Search queries timing out
- Inconsistent search results

**Troubleshooting Steps:**
```bash
1. Check Azure AI Search service status
2. Verify index schema and field mappings
3. Check indexer run history
4. Rebuild indexes if necessary
5. Monitor search service performance metrics
```

#### 3. Municipality Assistant Problems

**Symptoms:**
- Assistant not responding
- Incorrect or inappropriate responses
- OpenAI API errors

**Troubleshooting Steps:**
```bash
1. Verify OpenAI API key and quotas
2. Check assistant configuration
3. Review conversation logs
4. Test with simple queries
5. Update assistant instructions if needed
```

### Log Analysis

1. **Application Insights Queries**
   ```kql
   // Recent errors
   exceptions
   | where timestamp > ago(1h)
   | order by timestamp desc
   
   // Slow requests
   requests
   | where duration > 5000
   | order by timestamp desc
   
   // Document processing issues
   traces
   | where message contains "document processing"
   | where severityLevel >= 3
   ```

2. **System Health Checks**
   - Database connectivity tests
   - Storage account access verification
   - OpenAI API connectivity
   - Search service availability

### Emergency Procedures

1. **System Outage Response**
   ```
   Priority 1 (Complete Outage):
   1. Check Azure service health
   2. Verify DNS and CDN status
   3. Review recent deployments
   4. Engage on-call engineer
   5. Communicate with stakeholders
   ```

2. **Data Corruption Issues**
   ```
   Priority 1 (Data Loss Risk):
   1. Immediately stop data writes
   2. Assess corruption scope
   3. Initiate point-in-time restore
   4. Validate restored data
   5. Resume operations carefully
   ```

3. **Security Incidents**
   ```
   Priority 1 (Security Breach):
   1. Isolate affected systems
   2. Preserve evidence
   3. Notify security team
   4. Reset credentials
   5. Conduct forensic analysis
   ```

### Performance Optimization

1. **Database Optimization**
   - Monitor RU consumption patterns
   - Optimize query patterns
   - Review indexing policies
   - Consider partition key adjustments

2. **Search Performance**
   - Analyze slow search queries
   - Optimize index field configuration
   - Consider search service scaling
   - Implement result caching

3. **Application Performance**
   - Review slow API endpoints
   - Optimize database queries
   - Implement response caching
   - Monitor memory usage patterns

---

**Support Resources:**
- **Internal Documentation**: System architecture and API documentation
- **Azure Support**: For infrastructure-related issues
- **OpenAI Support**: For AI assistant configuration issues
- **Development Team**: For application bugs and feature requests

**Emergency Contacts:**
- **System Administrator**: [Primary contact]
- **Development Team Lead**: [Secondary contact]
- **IT Operations**: [Infrastructure support]
- **Security Team**: [Security incidents only]