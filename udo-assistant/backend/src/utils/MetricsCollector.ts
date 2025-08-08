/**
 * Metrics Collector for performance tracking and monitoring
 */

export interface MetricData {
  [key: string]: any;
}

export class MetricsCollector {
  private applicationName: string;

  constructor(applicationName: string = 'udo-assistant') {
    this.applicationName = applicationName;
  }

  recordEvent(eventName: string, data?: MetricData): void {
    const eventData = {
      timestamp: new Date().toISOString(),
      application: this.applicationName,
      eventName,
      ...data
    };

    // In production, this would send to Azure Application Insights
    // or other monitoring services
    console.log(`[METRIC EVENT] ${JSON.stringify(eventData)}`);
  }

  recordMetric(metricName: string, data?: MetricData): void {
    const metricData = {
      timestamp: new Date().toISOString(),
      application: this.applicationName,
      metricName,
      ...data
    };

    // In production, this would send metrics to monitoring service
    console.log(`[METRIC] ${JSON.stringify(metricData)}`);
  }

  recordTiming(operationName: string, duration: number, data?: MetricData): void {
    this.recordMetric(`${operationName}_duration`, {
      duration,
      ...data
    });
  }

  recordCounter(counterName: string, value: number = 1, data?: MetricData): void {
    this.recordMetric(`${counterName}_count`, {
      value,
      ...data
    });
  }
}