import { Request, Response } from "express";
import { sequelize } from "../db/connection";
import { 
  prepareEventData, 
  getPreciseTimestamp, 
  getUTCTimestamp,
  isValidSQLiteTimestamp,
  createStandardEvent,
  EVENT_CATEGORIES,
  EVENT_SEVERITIES,
  EVENT_NAMES,
  EventTimer,
  BaseEventData
} from "../utils/eventTimestamps";
import { getClientIP, getUserAgent } from "../utils/activityLogger";

/**
 * Create a new event with proper timestamp handling
 */
export const handleCreateEvent = async (req: Request, res: Response) => {
  try {
    const { eventName, eventData, category, severity } = req.body;
    
    if (!eventName) {
      return res.status(400).json({
        success: false,
        error: "eventName is required"
      });
    }

    // Prepare event data with proper timestamps
    const eventRecord = prepareEventData({
      event_name: eventName,
      event_data: eventData || {},
      category: category || EVENT_CATEGORIES.SYSTEM,
      severity: severity || EVENT_SEVERITIES.LOW,
      req
    });

    // Insert into events table
    await sequelize.query(
      `INSERT INTO events (event_name, event_data, user_id, ip_address, user_agent, severity, category, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      {
        replacements: [
          eventRecord.event_name,
          typeof eventRecord.event_data === 'string' ? eventRecord.event_data : JSON.stringify(eventRecord.event_data),
          eventRecord.user_id || null,
          eventRecord.ip_address || null,
          eventRecord.user_agent || null,
          eventRecord.severity,
          eventRecord.category,
          eventRecord.created_at
        ]
      }
    );

    res.status(201).json({
      success: true,
      message: "Event created successfully",
      event: eventRecord
    });

  } catch (error) {
    console.error("Error creating event:", error);
    res.status(500).json({
      success: false,
      error: "Failed to create event",
      details: error instanceof Error ? error.message : "Unknown error"
    });
  }
};

/**
 * Get all events with filtering and pagination
 */
export const handleGetEvents = async (req: Request, res: Response) => {
  try {
    const { 
      page = 1, 
      limit = 50, 
      category, 
      severity, 
      eventName,
      startDate,
      endDate,
      userId 
    } = req.query;

    const offset = (Number(page) - 1) * Number(limit);
    
    // Build WHERE clause dynamically
    const whereConditions: string[] = [];
    const replacements: any[] = [];

    if (category) {
      whereConditions.push("category = ?");
      replacements.push(category);
    }
    
    if (severity) {
      whereConditions.push("severity = ?");
      replacements.push(severity);
    }
    
    if (eventName) {
      whereConditions.push("event_name LIKE ?");
      replacements.push(`%${eventName}%`);
    }
    
    if (userId) {
      whereConditions.push("user_id = ?");
      replacements.push(userId);
    }

    if (startDate) {
      whereConditions.push("created_at >= ?");
      replacements.push(startDate);
    }

    if (endDate) {
      whereConditions.push("created_at <= ?");
      replacements.push(endDate);
    }

    const whereClause = whereConditions.length > 0 
      ? `WHERE ${whereConditions.join(' AND ')}`
      : '';

    // Get total count
    const [countResult] = await sequelize.query(
      `SELECT COUNT(*) as total FROM events ${whereClause}`,
      { replacements }
    );
    
    const total = (countResult as any)[0].total;

    // Get events with pagination
    const [events] = await sequelize.query(
      `SELECT * FROM events ${whereClause} 
       ORDER BY created_at DESC 
       LIMIT ? OFFSET ?`,
      { 
        replacements: [...replacements, Number(limit), offset]
      }
    );

    res.json({
      success: true,
      data: {
        events,
        pagination: {
          total,
          page: Number(page),
          limit: Number(limit),
          totalPages: Math.ceil(total / Number(limit))
        }
      }
    });

  } catch (error) {
    console.error("Error fetching events:", error);
    res.status(500).json({
      success: false,
      error: "Failed to fetch events",
      details: error instanceof Error ? error.message : "Unknown error"
    });
  }
};

/**
 * Get event statistics and analytics
 */
export const handleGetEventStatistics = async (req: Request, res: Response) => {
  try {
    // Use the view we created
    const [viewStats] = await sequelize.query(
      "SELECT * FROM event_statistics ORDER BY event_date DESC LIMIT 30"
    );

    // Get additional real-time statistics
    const [totalEvents] = await sequelize.query(
      "SELECT COUNT(*) as total FROM events"
    );

    const [eventsToday] = await sequelize.query(
      "SELECT COUNT(*) as total FROM events WHERE DATE(created_at) = DATE('now')"
    );

    const [severityBreakdown] = await sequelize.query(`
      SELECT severity, COUNT(*) as count 
      FROM events 
      GROUP BY severity 
      ORDER BY 
        CASE severity 
          WHEN 'critical' THEN 1 
          WHEN 'high' THEN 2 
          WHEN 'medium' THEN 3 
          WHEN 'low' THEN 4 
        END
    `);

    const [categoryBreakdown] = await sequelize.query(`
      SELECT category, COUNT(*) as count 
      FROM events 
      GROUP BY category 
      ORDER BY count DESC
    `);

    const [recentEvents] = await sequelize.query(
      "SELECT * FROM events ORDER BY created_at DESC LIMIT 10"
    );

    res.json({
      success: true,
      data: {
        summary: {
          totalEvents: (totalEvents as any)[0].total,
          eventsToday: (eventsToday as any)[0].total
        },
        viewStatistics: viewStats,
        severityBreakdown,
        categoryBreakdown,
        recentEvents
      }
    });

  } catch (error) {
    console.error("Error fetching event statistics:", error);
    res.status(500).json({
      success: false,
      error: "Failed to fetch event statistics",
      details: error instanceof Error ? error.message : "Unknown error"
    });
  }
};

/**
 * Timestamp validation and debugging endpoint
 */
export const handleTimestampDebug = async (req: Request, res: Response) => {
  try {
    const currentTime = new Date();
    
    // Test different timestamp formats
    const timestamps = {
      javascript: currentTime.toISOString(),
      sqlitePrecise: getPreciseTimestamp(),
      sqliteUtc: getUTCTimestamp(),
      unixTimestamp: currentTime.getTime(),
      sqliteNow: null as any,
      sqliteNowPrecise: null as any
    };

    // Get SQLite's current timestamp
    const [sqliteNowResult] = await sequelize.query("SELECT datetime('now') as current_time");
    const [sqlitePreciseResult] = await sequelize.query("SELECT strftime('%Y-%m-%d %H:%M:%f', 'now') as precise_time");
    
    timestamps.sqliteNow = (sqliteNowResult as any)[0].current_time;
    timestamps.sqliteNowPrecise = (sqlitePreciseResult as any)[0].precise_time;

    // Test timestamp validation
    const validationTests = {
      validPrecise: isValidSQLiteTimestamp(getPreciseTimestamp()),
      validISO: isValidSQLiteTimestamp(currentTime.toISOString()),
      invalidFormat: isValidSQLiteTimestamp("invalid-timestamp")
    };

    // Test trigger functionality by creating a test event
    const testEvent = prepareEventData({
      event_name: 'timestamp_debug_test',
      category: EVENT_CATEGORIES.SYSTEM,
      severity: EVENT_SEVERITIES.LOW,
      event_data: { test: true, timestamp: currentTime.toISOString() },
      req
    });

    // Insert test event and retrieve it to see actual stored timestamp
    await sequelize.query(
      `INSERT INTO events (event_name, event_data, user_id, ip_address, user_agent, severity, category)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      {
        replacements: [
          testEvent.event_name,
          typeof testEvent.event_data === 'string' ? testEvent.event_data : JSON.stringify(testEvent.event_data),
          testEvent.user_id || null,
          testEvent.ip_address || null,
          testEvent.user_agent || null,
          testEvent.severity,
          testEvent.category
        ]
      }
    );

    // Retrieve the created event to see the actual timestamp
    const [createdEvent] = await sequelize.query(
      "SELECT * FROM events WHERE event_name = 'timestamp_debug_test' ORDER BY created_at DESC LIMIT 1"
    );

    // Test timer functionality
    const timer = new EventTimer('debug_performance');
    await new Promise(resolve => setTimeout(resolve, 100)); // Simulate work
    const timerEvent = timer.complete({ debugTest: true });

    res.json({
      success: true,
      data: {
        timestamps,
        validationTests,
        testEvent,
        createdEvent: (createdEvent as any)[0],
        timerEvent,
        constants: {
          categories: EVENT_CATEGORIES,
          severities: EVENT_SEVERITIES,
          commonEventNames: EVENT_NAMES
        },
        requestContext: {
          ip: getClientIP(req),
          userAgent: getUserAgent(req),
          userId: (req as any).user?.id || null
        }
      }
    });

  } catch (error) {
    console.error("Error in timestamp debug:", error);
    res.status(500).json({
      success: false,
      error: "Failed to debug timestamps",
      details: error instanceof Error ? error.message : "Unknown error"
    });
  }
};

/**
 * Bulk create events for testing
 */
export const handleBulkCreateEvents = async (req: Request, res: Response) => {
  try {
    const { events, category = EVENT_CATEGORIES.SYSTEM } = req.body;
    
    if (!Array.isArray(events)) {
      return res.status(400).json({
        success: false,
        error: "events must be an array"
      });
    }

    const preparedEvents = events.map(event => prepareEventData({
      ...event,
      category: event.category || category,
      req
    }));

    // Use a transaction for bulk insert
    await sequelize.transaction(async (transaction) => {
      for (const event of preparedEvents) {
        await sequelize.query(
          `INSERT INTO events (event_name, event_data, user_id, ip_address, user_agent, severity, category, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          {
            replacements: [
              event.event_name,
              typeof event.event_data === 'string' ? event.event_data : JSON.stringify(event.event_data),
              event.user_id || null,
              event.ip_address || null,
              event.user_agent || null,
              event.severity,
              event.category,
              event.created_at
            ],
            transaction
          }
        );
      }
    });

    res.status(201).json({
      success: true,
      message: `Successfully created ${preparedEvents.length} events`,
      count: preparedEvents.length
    });

  } catch (error) {
    console.error("Error bulk creating events:", error);
    res.status(500).json({
      success: false,
      error: "Failed to bulk create events",
      details: error instanceof Error ? error.message : "Unknown error"
    });
  }
};

/**
 * Clean up old events (maintenance endpoint)
 */
export const handleCleanupEvents = async (req: Request, res: Response) => {
  try {
    const { daysToKeep = 90, category, severity } = req.query;
    
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - Number(daysToKeep));
    
    let whereClause = "WHERE created_at < ?";
    const replacements: any[] = [cutoffDate.toISOString()];
    
    if (category) {
      whereClause += " AND category = ?";
      replacements.push(category);
    }
    
    if (severity) {
      whereClause += " AND severity = ?";
      replacements.push(severity);
    }

    const [result] = await sequelize.query(
      `DELETE FROM events ${whereClause}`,
      { replacements }
    );

    res.json({
      success: true,
      message: "Events cleaned up successfully",
      cutoffDate: cutoffDate.toISOString(),
      deletedCount: (result as any).changes || 0
    });

  } catch (error) {
    console.error("Error cleaning up events:", error);
    res.status(500).json({
      success: false,
      error: "Failed to cleanup events",
      details: error instanceof Error ? error.message : "Unknown error"
    });
  }
};
