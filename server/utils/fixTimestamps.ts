import { FileActivity } from "../db/connection";
import { Op } from "sequelize";

/**
 * Fix null timestamps in existing activity records
 */
export async function fixNullTimestamps(): Promise<{
  fixed: number;
  errors: string[];
}> {
  const errors: string[] = [];
  let fixed = 0;

  try {
    console.log("🔧 Fixing null timestamps in activity logs...");

    // Find all activities with null timestamps
    const nullTimestampActivities = await FileActivity.findAll({
      where: {
        created_at: {
          [Op.is]: null
        }
      },
      order: [['id', 'ASC']]
    });

    console.log(`📊 Found ${nullTimestampActivities.length} activities with null timestamps`);

    if (nullTimestampActivities.length === 0) {
      console.log("✅ No activities with null timestamps found");
      return { fixed: 0, errors: [] };
    }

    // Set timestamps for each activity - spreading them out over time
    const baseTime = new Date(Date.now() - (nullTimestampActivities.length * 1000)); // Start from N seconds ago
    
    for (let i = 0; i < nullTimestampActivities.length; i++) {
      const activity = nullTimestampActivities[i];
      
      try {
        // Set each activity 1 second apart from the previous one
        const timestamp = new Date(baseTime.getTime() + (i * 1000));
        
        await activity.update({
          created_at: timestamp
        });
        
        fixed++;
        
        if ((i + 1) % 50 === 0) {
          console.log(`📝 Fixed ${i + 1}/${nullTimestampActivities.length} timestamps...`);
        }
      } catch (error: any) {
        const errorMsg = `Failed to fix timestamp for activity ${activity.id}: ${error.message}`;
        console.error(errorMsg);
        errors.push(errorMsg);
      }
    }

    console.log(`✅ Fixed ${fixed} null timestamps`);
    return { fixed, errors };

  } catch (error: any) {
    const errorMsg = `Fatal error during timestamp fix: ${error.message}`;
    console.error(errorMsg);
    errors.push(errorMsg);
    return { fixed, errors };
  }
}

/**
 * Create test activities with proper timestamps to verify the system
 */
export async function createTestActivities(userId: string): Promise<{
  created: number;
  errors: string[];
}> {
  const errors: string[] = [];
  let created = 0;

  try {
    console.log("🧪 Creating test activities with proper timestamps...");

    const testActivities = [
      { action: 'login', details: 'Test login activity' },
      { action: 'logout', details: 'Test logout activity' },
      { action: 'uploaded', details: 'Test upload activity' },
      { action: 'downloaded', details: 'Test download activity' },
    ] as const;

    for (let i = 0; i < testActivities.length; i++) {
      const { action, details } = testActivities[i];
      
      try {
        // Create each activity 30 seconds apart
        const timestamp = new Date(Date.now() - ((testActivities.length - i) * 30000));
        
        await FileActivity.create({
          file_id: null,
          user_id: userId,
          action,
          details,
          ip_address: '192.168.1.100',
          user_agent: 'Mozilla/5.0 (Test Browser)',
          created_at: timestamp
        });
        
        created++;
        console.log(`✅ Created test ${action} activity with timestamp: ${timestamp.toISOString()}`);
      } catch (error: any) {
        const errorMsg = `Failed to create test activity ${action}: ${error.message}`;
        console.error(errorMsg);
        errors.push(errorMsg);
      }
    }

    console.log(`🧪 Created ${created} test activities`);
    return { created, errors };

  } catch (error: any) {
    const errorMsg = `Fatal error during test activity creation: ${error.message}`;
    console.error(errorMsg);
    errors.push(errorMsg);
    return { created, errors };
  }
}
