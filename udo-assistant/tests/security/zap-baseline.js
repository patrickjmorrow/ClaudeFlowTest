/**
 * OWASP ZAP Baseline Security Testing
 * Automated security vulnerability scanning
 */

const { spawn } = require('child_process');
const fs = require('fs').promises;
const path = require('path');

class ZAPSecurityScan {
  constructor(options = {}) {
    this.options = {
      targetUrl: options.targetUrl || 'http://localhost:3001',
      reportPath: options.reportPath || path.join(__dirname, 'zap-report.html'),
      jsonReportPath: options.jsonReportPath || path.join(__dirname, 'zap-report.json'),
      configPath: options.configPath || path.join(__dirname, 'zap-config.json'),
      timeout: options.timeout || 300000, // 5 minutes
      zapPath: options.zapPath || 'zap-baseline.py',
      ...options
    };
  }

  /**
   * Generate ZAP configuration
   */
  async generateConfig() {
    const config = {
      // Authentication configuration
      authentication: {
        type: 'form',
        loginUrl: `${this.options.targetUrl}/api/auth/login`,
        loginRequestData: 'email=test@example.com&password=testpassword123',
        usernameParameter: 'email',
        passwordParameter: 'password',
        loginSuccessIndicator: 'token',
        loginFailureIndicator: 'error'
      },

      // Context configuration
      contexts: [
        {
          name: 'UDO Assistant API',
          urls: [
            `${this.options.targetUrl}/api/*`,
            `${this.options.targetUrl}/admin/*`
          ],
          excludeUrls: [
            `${this.options.targetUrl}/api/health`,
            `${this.options.targetUrl}/api/metrics`
          ]
        }
      ],

      // Spider configuration
      spider: {
        maxDepth: 5,
        maxChildren: 20,
        acceptCookies: true,
        handleParameters: true
      },

      // Active scan configuration
      activeScan: {
        policy: 'Default Policy',
        scanUnits: [
          'Cross Site Scripting (Reflected)',
          'Cross Site Scripting (Persistent)',
          'SQL Injection',
          'Path Traversal',
          'Remote File Inclusion',
          'Server Side Include',
          'Script Active Scan Rules',
          'Server Side Code Injection',
          'External Redirect',
          'CRLF Injection',
          'Parameter Tampering',
          'Generic Padding Oracle',
          'Expression Language Injection',
          'Insecure HTTP Method',
          'HTTP Parameter Override'
        ]
      },

      // Passive scan configuration
      passiveScan: {
        scanOnlyInScope: true,
        enableTags: [
          'Information Disclosure',
          'Cross-Domain Misconfiguration',
          'Content Type Missing',
          'Cookie Security',
          'CSP',
          'HTTPS Content Available via HTTP',
          'Missing Security Headers',
          'Mixed Content',
          'Private IP Disclosure',
          'Session ID in URL Rewrite',
          'Timestamp Disclosure',
          'Username Hash Found',
          'X-AspNet-Version Response Header',
          'X-Debug-Token Information Leak'
        ]
      },

      // Reporting configuration
      reporting: {
        format: ['html', 'json', 'xml'],
        includePassedItems: false,
        includeDetails: true,
        riskFilter: 'High,Medium,Low,Informational'
      }
    };

    await fs.writeFile(this.options.configPath, JSON.stringify(config, null, 2));
    return config;
  }

  /**
   * Run ZAP baseline scan
   */
  async runBaselineScan() {
    console.log('🔒 Starting OWASP ZAP Security Baseline Scan');
    console.log(`Target: ${this.options.targetUrl}`);

    await this.generateConfig();

    return new Promise((resolve, reject) => {
      const args = [
        '-t', this.options.targetUrl,
        '-r', this.options.reportPath,
        '-J', this.options.jsonReportPath,
        '-c', this.options.configPath,
        '-d',  // Enable debug output
        '-P',  // Specify a non-standard port if needed
        '-l', 'WARN' // Log level
      ];

      console.log(`Running: ${this.options.zapPath} ${args.join(' ')}`);

      const zapProcess = spawn(this.options.zapPath, args, {
        stdio: ['inherit', 'pipe', 'pipe'],
        timeout: this.options.timeout
      });

      let stdout = '';
      let stderr = '';

      zapProcess.stdout.on('data', (data) => {
        stdout += data.toString();
        process.stdout.write(data);
      });

      zapProcess.stderr.on('data', (data) => {
        stderr += data.toString();
        process.stderr.write(data);
      });

      zapProcess.on('close', async (code) => {
        try {
          const results = await this.parseResults();
          
          if (code === 0) {
            console.log('✅ ZAP scan completed successfully');
            resolve({ code, results, stdout, stderr });
          } else if (code === 1) {
            console.warn('⚠️ ZAP scan completed with warnings (low/medium issues found)');
            resolve({ code, results, stdout, stderr, hasWarnings: true });
          } else if (code === 2) {
            console.error('❌ ZAP scan found high-severity vulnerabilities');
            reject(new Error(`ZAP scan failed with code ${code}: High-severity vulnerabilities found`));
          } else {
            reject(new Error(`ZAP scan failed with code ${code}`));
          }
        } catch (error) {
          reject(error);
        }
      });

      zapProcess.on('error', (error) => {
        reject(new Error(`Failed to start ZAP process: ${error.message}`));
      });
    });
  }

  /**
   * Parse ZAP scan results
   */
  async parseResults() {
    try {
      const reportContent = await fs.readFile(this.options.jsonReportPath, 'utf8');
      const report = JSON.parse(reportContent);
      
      const summary = {
        totalAlerts: report.site?.[0]?.alerts?.length || 0,
        alertsByRisk: {
          high: 0,
          medium: 0,
          low: 0,
          informational: 0
        },
        alertsByType: {},
        recommendations: []
      };

      // Process alerts
      if (report.site?.[0]?.alerts) {
        report.site[0].alerts.forEach(alert => {
          // Count by risk level
          const risk = alert.riskdesc?.toLowerCase().split(' ')[0] || 'unknown';
          if (summary.alertsByRisk[risk] !== undefined) {
            summary.alertsByRisk[risk]++;
          }

          // Count by type
          const alertName = alert.alert || 'Unknown';
          summary.alertsByType[alertName] = (summary.alertsByType[alertName] || 0) + 1;

          // Generate recommendations for high/medium risks
          if (['high', 'medium'].includes(risk)) {
            summary.recommendations.push({
              alert: alertName,
              risk: risk,
              description: alert.desc,
              solution: alert.solution,
              reference: alert.reference,
              instances: alert.instances?.length || 0
            });
          }
        });
      }

      return summary;
    } catch (error) {
      console.warn('Warning: Could not parse ZAP results:', error.message);
      return { error: error.message };
    }
  }

  /**
   * Run custom security tests
   */
  async runCustomSecurityTests() {
    console.log('🔍 Running custom security tests...');
    
    const tests = [
      this.testSQLInjection,
      this.testXSSVulnerabilities,
      this.testCSRFProtection,
      this.testAuthenticationBypass,
      this.testAuthorizationFlaws,
      this.testInputValidation,
      this.testSecurityHeaders,
      this.testFileUploadSecurity,
      this.testAPISecurityMisconfigurations
    ];

    const results = [];
    
    for (const test of tests) {
      try {
        const result = await test.call(this);
        results.push(result);
      } catch (error) {
        results.push({
          testName: test.name,
          status: 'error',
          error: error.message
        });
      }
    }

    return results;
  }

  /**
   * Test SQL Injection vulnerabilities
   */
  async testSQLInjection() {
    const testCases = [
      "'; DROP TABLE users; --",
      "1' OR '1'='1",
      "admin'--",
      "' UNION SELECT null, null, null--",
      "'; WAITFOR DELAY '00:00:05'--"
    ];

    const vulnerabilities = [];

    for (const payload of testCases) {
      try {
        // Test search endpoint
        const response = await fetch(`${this.options.targetUrl}/api/search`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: payload,
            municipalityId: 'test-municipality'
          })
        });

        // Check for SQL error messages in response
        const text = await response.text();
        if (text.includes('SQL') || text.includes('mysql') || text.includes('postgres') || 
            text.includes('ORA-') || text.includes('Microsoft')) {
          vulnerabilities.push({
            payload,
            endpoint: '/api/search',
            response: text.substring(0, 200)
          });
        }
      } catch (error) {
        // Network errors are expected for some payloads
      }
    }

    return {
      testName: 'SQL Injection',
      status: vulnerabilities.length > 0 ? 'vulnerable' : 'secure',
      vulnerabilities
    };
  }

  /**
   * Test XSS vulnerabilities
   */
  async testXSSVulnerabilities() {
    const xssPayloads = [
      '<script>alert("XSS")</script>',
      '"><script>alert("XSS")</script>',
      "javascript:alert('XSS')",
      '<img src=x onerror=alert("XSS")>',
      '<svg onload=alert("XSS")>',
      '{{constructor.constructor("alert(\\"XSS\\")")()}}'
    ];

    const vulnerabilities = [];

    for (const payload of xssPayloads) {
      try {
        // Test various endpoints that might reflect user input
        const endpoints = [
          { url: '/api/search', method: 'POST', body: { query: payload } },
          { url: '/api/documents/upload', method: 'POST', body: { filename: payload } }
        ];

        for (const endpoint of endpoints) {
          const response = await fetch(`${this.options.targetUrl}${endpoint.url}`, {
            method: endpoint.method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(endpoint.body)
          });

          const text = await response.text();
          
          // Check if payload is reflected unescaped
          if (text.includes(payload) && !text.includes('&lt;') && !text.includes('&#x3C;')) {
            vulnerabilities.push({
              payload,
              endpoint: endpoint.url,
              method: endpoint.method
            });
          }
        }
      } catch (error) {
        // Continue with other tests
      }
    }

    return {
      testName: 'Cross-Site Scripting (XSS)',
      status: vulnerabilities.length > 0 ? 'vulnerable' : 'secure',
      vulnerabilities
    };
  }

  /**
   * Test CSRF protection
   */
  async testCSRFProtection() {
    try {
      // Test state-changing operations without CSRF tokens
      const response = await fetch(`${this.options.targetUrl}/api/documents/upload`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ test: 'csrf' })
      });

      // Should require CSRF token or proper authentication
      const isProtected = response.status === 403 || response.status === 401;

      return {
        testName: 'CSRF Protection',
        status: isProtected ? 'secure' : 'vulnerable',
        details: `Response status: ${response.status}`
      };
    } catch (error) {
      return {
        testName: 'CSRF Protection',
        status: 'error',
        error: error.message
      };
    }
  }

  /**
   * Test authentication bypass
   */
  async testAuthenticationBypass() {
    const bypassAttempts = [];

    // Test accessing protected endpoints without authentication
    const protectedEndpoints = [
      '/api/admin/system/health',
      '/api/admin/municipalities',
      '/api/documents/upload',
      '/api/assistants/create'
    ];

    for (const endpoint of protectedEndpoints) {
      try {
        const response = await fetch(`${this.options.targetUrl}${endpoint}`);
        
        if (response.status === 200) {
          bypassAttempts.push({
            endpoint,
            status: response.status,
            issue: 'Endpoint accessible without authentication'
          });
        }
      } catch (error) {
        // Expected for protected endpoints
      }
    }

    return {
      testName: 'Authentication Bypass',
      status: bypassAttempts.length > 0 ? 'vulnerable' : 'secure',
      vulnerabilities: bypassAttempts
    };
  }

  /**
   * Test authorization flaws
   */
  async testAuthorizationFlaws() {
    // This would require implementing user context switching
    // For now, return a placeholder
    return {
      testName: 'Authorization Flaws',
      status: 'not_implemented',
      message: 'Requires user context implementation'
    };
  }

  /**
   * Test input validation
   */
  async testInputValidation() {
    const malformedInputs = [
      { field: 'email', value: 'not-an-email' },
      { field: 'municipalityId', value: '../../../etc/passwd' },
      { field: 'query', value: 'A'.repeat(10000) }, // Very long input
      { field: 'fileSize', value: -1 },
      { field: 'category', value: '<script>alert(1)</script>' }
    ];

    const validationIssues = [];

    for (const input of malformedInputs) {
      try {
        const response = await fetch(`${this.options.targetUrl}/api/search`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ [input.field]: input.value })
        });

        // Should return 400 for malformed input
        if (response.status === 200) {
          validationIssues.push({
            field: input.field,
            value: input.value.substring(0, 50),
            issue: 'Input accepted without validation'
          });
        }
      } catch (error) {
        // Network errors expected for some malformed inputs
      }
    }

    return {
      testName: 'Input Validation',
      status: validationIssues.length > 0 ? 'vulnerable' : 'secure',
      vulnerabilities: validationIssues
    };
  }

  /**
   * Test security headers
   */
  async testSecurityHeaders() {
    try {
      const response = await fetch(`${this.options.targetUrl}/api/health`);
      const headers = response.headers;

      const requiredHeaders = {
        'x-frame-options': 'Clickjacking protection',
        'x-content-type-options': 'MIME type sniffing protection',
        'x-xss-protection': 'XSS filter',
        'strict-transport-security': 'HTTPS enforcement',
        'content-security-policy': 'Content Security Policy',
        'referrer-policy': 'Referrer information control'
      };

      const missingHeaders = [];

      for (const [header, purpose] of Object.entries(requiredHeaders)) {
        if (!headers.has(header)) {
          missingHeaders.push({ header, purpose });
        }
      }

      return {
        testName: 'Security Headers',
        status: missingHeaders.length === 0 ? 'secure' : 'needs_improvement',
        missingHeaders
      };
    } catch (error) {
      return {
        testName: 'Security Headers',
        status: 'error',
        error: error.message
      };
    }
  }

  /**
   * Test file upload security
   */
  async testFileUploadSecurity() {
    const maliciousFiles = [
      { name: 'malicious.php', content: '<?php system($_GET["cmd"]); ?>' },
      { name: 'script.html', content: '<script>alert("XSS")</script>' },
      { name: 'large.txt', content: 'A'.repeat(100 * 1024 * 1024) }, // 100MB
      { name: '../../../etc/passwd.txt', content: 'path traversal test' }
    ];

    const uploadIssues = [];

    for (const file of maliciousFiles) {
      try {
        const formData = new FormData();
        formData.append('file', new Blob([file.content]), file.name);
        formData.append('municipalityId', 'test');

        const response = await fetch(`${this.options.targetUrl}/api/documents/upload`, {
          method: 'POST',
          body: formData
        });

        // Should reject malicious files
        if (response.status === 200 || response.status === 201) {
          uploadIssues.push({
            filename: file.name,
            issue: 'Malicious file accepted'
          });
        }
      } catch (error) {
        // Expected for blocked uploads
      }
    }

    return {
      testName: 'File Upload Security',
      status: uploadIssues.length === 0 ? 'secure' : 'vulnerable',
      vulnerabilities: uploadIssues
    };
  }

  /**
   * Test API security misconfigurations
   */
  async testAPISecurityMisconfigurations() {
    const issues = [];

    // Test for verbose error messages
    try {
      const response = await fetch(`${this.options.targetUrl}/api/non-existent-endpoint`);
      const text = await response.text();
      
      if (text.includes('Error:') || text.includes('Exception:') || 
          text.includes('stack trace') || text.includes('src/')) {
        issues.push({
          type: 'Information Disclosure',
          description: 'Verbose error messages expose implementation details'
        });
      }
    } catch (error) {
      // Expected
    }

    // Test for unnecessary HTTP methods
    const methodTests = ['OPTIONS', 'TRACE', 'CONNECT'];
    for (const method of methodTests) {
      try {
        const response = await fetch(`${this.options.targetUrl}/api/health`, { method });
        if (response.status < 400) {
          issues.push({
            type: 'HTTP Method Misconfiguration',
            description: `${method} method unnecessarily enabled`
          });
        }
      } catch (error) {
        // Expected
      }
    }

    return {
      testName: 'API Security Misconfigurations',
      status: issues.length === 0 ? 'secure' : 'needs_improvement',
      issues
    };
  }

  /**
   * Generate comprehensive security report
   */
  async generateSecurityReport(zapResults, customResults) {
    const report = {
      timestamp: new Date().toISOString(),
      target: this.options.targetUrl,
      zapScan: zapResults,
      customTests: customResults,
      summary: {
        totalIssues: 0,
        criticalIssues: 0,
        highIssues: 0,
        mediumIssues: 0,
        lowIssues: 0,
        recommendations: []
      }
    };

    // Aggregate results
    if (zapResults.alertsByRisk) {
      report.summary.highIssues += zapResults.alertsByRisk.high || 0;
      report.summary.mediumIssues += zapResults.alertsByRisk.medium || 0;
      report.summary.lowIssues += zapResults.alertsByRisk.low || 0;
    }

    customResults.forEach(result => {
      if (result.status === 'vulnerable') {
        const count = result.vulnerabilities?.length || 1;
        report.summary.mediumIssues += count;
      }
    });

    report.summary.totalIssues = 
      report.summary.criticalIssues +
      report.summary.highIssues +
      report.summary.mediumIssues +
      report.summary.lowIssues;

    // Save report
    const reportPath = path.join(__dirname, 'security-report.json');
    await fs.writeFile(reportPath, JSON.stringify(report, null, 2));

    return report;
  }
}

// Main execution function
async function runSecurityScan(options = {}) {
  const scanner = new ZAPSecurityScan(options);

  try {
    console.log('🔒 Starting comprehensive security scan...');

    // Run ZAP baseline scan
    const zapResults = await scanner.runBaselineScan();

    // Run custom security tests
    const customResults = await scanner.runCustomSecurityTests();

    // Generate comprehensive report
    const report = await scanner.generateSecurityReport(zapResults.results, customResults);

    console.log('\n📋 Security Scan Summary:');
    console.log(`Total Issues: ${report.summary.totalIssues}`);
    console.log(`High Risk: ${report.summary.highIssues}`);
    console.log(`Medium Risk: ${report.summary.mediumIssues}`);
    console.log(`Low Risk: ${report.summary.lowIssues}`);

    if (report.summary.totalIssues === 0) {
      console.log('✅ No security issues detected!');
      return 0;
    } else if (report.summary.highIssues > 0) {
      console.log('❌ High-severity security issues found!');
      return 2;
    } else {
      console.log('⚠️ Security issues detected (low/medium severity)');
      return 1;
    }
  } catch (error) {
    console.error('❌ Security scan failed:', error);
    return 3;
  }
}

// Run if called directly
if (require.main === module) {
  const targetUrl = process.env.TARGET_URL || 'http://localhost:3001';
  runSecurityScan({ targetUrl })
    .then(exitCode => process.exit(exitCode))
    .catch(error => {
      console.error(error);
      process.exit(3);
    });
}

module.exports = { ZAPSecurityScan, runSecurityScan };