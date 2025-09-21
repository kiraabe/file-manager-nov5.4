/**
 * Utility to fix activity log timestamps in the database
 * This addresses the issue where activities may have null or incorrect timestamps
 */

import { FileActivity } from "../db/connection";
import { Op } from "sequelize";

/**
 * Fix activity logs with null or invalid timestamps
 */
export async function fixActivityTimestamps(): Promise<{
  fixed: number;
  errors: string[];
}> {
  const errors: string[] = [];
  let fixed = 0;

  try {
    console.log("🔧 Starting activity timestamp fix...");

    // Find activities with null or invalid timestamps
    const activitiesWithBadTimestamps = await FileActivity.findAll({
      where: {
        [Op.or]: [
          { created_at: null },
          { created_at: { [Op.eq]: '1970-01-01 00:00:00' } },
          { created_at: { [Op.eq]: '0000-00-00 00:00:00' } },
        ]
      },
      order: [['id', 'ASC']], // Order by ID to maintain some sequence
    });

    console.log(`📊 Found ${activitiesWithBadTimestamps.length} activities with bad timestamps`);

    if (activitiesWithBadTimestamps.length === 0) {
      console.log("✅ No activities found with bad timestamps");
      return { fixed: 0, errors: [] };
    }

    // Fix timestamps by setting them to incremental times
    // This ensures each activity has a unique timestamp while maintaining order
    const baseTime = new Date('2024-01-01T00:00:00.000Z'); // Use a reasonable base time
    
    for (let i = 0; i < activitiesWithBadTimestamps.length; i++) {
      const activity = activitiesWithBadTimestamps[i];
      
      try {
        // Set timestamp to base time + index * 1000ms (1 second apart)
        // This ensures they're all different and in sequence
        const newTimestamp = new Date(baseTime.getTime() + (i * 1000));
        
        await activity.update({
          created_at: newTimestamp
        });
        
        fixed++;
        
        if (i % 100 === 0) {
          console.log(`📝 Fixed ${i + 1}/${activitiesWithBadTimestamps.length} timestamps...`);
        }
      } catch (error: any) {
        const errorMsg = `Failed to fix timestamp for activity ${activity.id}: ${error.message}`;
        console.error(errorMsg);
        errors.push(errorMsg);
      }
    }

    console.log(`✅ Fixed ${fixed} activity timestamps`);
    
    if (errors.length > 0) {
      console.warn(`⚠️ ${errors.length} errors occurred during timestamp fix`);
    }

    return { fixed, errors };

  } catch (error: any) {
    const errorMsg = `Fatal error during timestamp fix: ${error.message}`;
    console.error(errorMsg);
    errors.push(errorMsg);
    return { fixed, errors };
  }
}

/**
 * Update existing activities to have properly spaced timestamps
 * This spreads out activities that might have been created at the same time
 */
export async function spreadActivityTimestamps(): Promise<{
  updated: number;
  errors: string[];
}> {
  const errors: string[] = [];
  let updated = 0;

  try {
    console.log("🔧 Starting timestamp spreading...");

    // Find activities grouped by same timestamp
    const activitiesGroupedByTime = await FileActivity.findAll({
      attributes: ['created_at'],
      group: ['created_at'],
      having: FileActivity.sequelize.literal('COUNT(*) > 1'),
      raw: true,
    });

    console.log(`📊 Found ${activitiesGroupedByTime.length} timestamp groups with duplicates`);

    if (activitiesGroupedByTime.length === 0) {
      console.log("✅ No duplicate timestamps found");
      return { updated: 0, errors: [] };
    }

    // For each duplicate timestamp group, spread the activities
    for (const group of activitiesGroupedByTime) {
      try {
        const duplicateTimestamp = group.created_at;
        
        // Get all activities with this timestamp
        const duplicateActivities = await FileActivity.findAll({
          where: { created_at: duplicateTimestamp },
          order: [['id', 'ASC']], // Maintain ID order
        });

        console.log(`📝 Spreading ${duplicateActivities.length} activities from ${duplicateTimestamp}...`);

        // Update each activity with a slightly different timestamp
        for (let i = 0; i < duplicateActivities.length; i++) {
          const activity = duplicateActivities[i];
          
          if (i === 0) {
            // Keep the first one as is
            continue;
          }
          
          // Add milliseconds to subsequent activities
          const baseTime = new Date(duplicateTimestamp);
          const newTimestamp = new Date(baseTime.getTime() + (i * 100)); // 100ms apart
          
          await activity.update({
            created_at: newTimestamp
          });
          
          updated++;
        }
      } catch (error: any) {
        const errorMsg = `Failed to spread timestamps for group: ${error.message}`;
        console.error(errorMsg);
        errors.push(errorMsg);
      }
    }

    console.log(`✅ Updated ${updated} activity timestamps`);
    
    if (errors.length > 0) {
      console.warn(`⚠️ ${errors.length} errors occurred during timestamp spreading`);
    }

    return { updated, errors };

  } catch (error: any) {
    const errorMsg = `Fatal error during timestamp spreading: ${error.message}`;
    console.error(errorMsg);
    errors.push(errorMsg);
    return { updated, errors };
  }
}

/**
 * Comprehensive fix for all activity timestamp issues
 */
export async function fixAllActivityTimestamps(): Promise<{
  totalFixed: number;
  totalUpdated: number;
  errors: string[];
}> {
  console.log("🚀 Starting comprehensive activity timestamp fix...");
  
  const allErrors: string[] = [];
  
  // Step 1: Fix null/invalid timestamps
  const fixResult = await fixActivityTimestamps();
  allErrors.push(...fixResult.errors);
  
  // Step 2: Spread duplicate timestamps
  const spreadResult = await spreadActivityTimestamps();
  allErrors.push(...spreadResult.errors);
  
  console.log("✅ Comprehensive timestamp fix completed");
  console.log(`📊 Summary: ${fixResult.fixed} fixed, ${spreadResult.updated} spread, ${allErrors.length} errors`);
  
  return {
    totalFixed: fixResult.fixed,
    totalUpdated: spreadResult.updated,
    errors: allErrors,
  };
}
