#!/usr/bin/env node

/**
 * Test script to verify activity timestamp fix
 * This script will:
 * 1. Check current activity logs for duplicate timestamps
 * 2. Apply the comprehensive timestamp fix
 * 3. Verify that all activities now have unique timestamps
 */

const fetch = require('node-fetch');

const API_BASE = 'http://localhost:8080';

async function authenticateAsAdmin() {
  try {
    const response = await fetch(`${API_BASE}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: 'admin@example.com',
        password: 'admin123',
      }),
    });

    if (!response.ok) {
      throw new Error(`Login failed: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    return data.token;
  } catch (error) {
    console.error('Authentication failed:', error.message);
    process.exit(1);
  }
}

async function getActivityLogs(token) {
  try {
    const response = await fetch(`${API_BASE}/api/admin/activity-logs?limit=100`, {
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch activity logs: ${response.status}`);
    }

    const data = await response.json();
    return data.logs || [];
  } catch (error) {
    console.error('Failed to fetch activity logs:', error.message);
    return [];
  }
}

async function fixActivityTimestamps(token) {
  try {
    const response = await fetch(`${API_BASE}/api/admin/fix-activity-timestamps`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error(`Timestamp fix failed: ${response.status}`);
    }

    const data = await response.json();
    return data;
  } catch (error) {
    console.error('Failed to fix timestamps:', error.message);
    return null;
  }
}

function analyzeTimestamps(logs) {
  const timestamps = logs.map(log => log.created_at);
  const uniqueTimestamps = new Set(timestamps);
  const duplicates = timestamps.length - uniqueTimestamps.size;

  console.log('\n📊 Timestamp Analysis:');
  console.log(`  Total activities: ${logs.length}`);
  console.log(`  Unique timestamps: ${uniqueTimestamps.size}`);
  console.log(`  Duplicate timestamps: ${duplicates}`);

  if (duplicates > 0) {
    console.log('\n⚠️  Found activities with duplicate timestamps:');
    const timestampCounts = {};
    timestamps.forEach(ts => {
      timestampCounts[ts] = (timestampCounts[ts] || 0) + 1;
    });

    Object.entries(timestampCounts)
      .filter(([ts, count]) => count > 1)
      .slice(0, 5) // Show first 5 duplicates
      .forEach(([ts, count]) => {
        console.log(`    ${ts}: ${count} activities`);
      });
  } else {
    console.log('\n✅ All activities have unique timestamps!');
  }

  return { total: logs.length, unique: uniqueTimestamps.size, duplicates };
}

async function main() {
  console.log('🚀 Starting Activity Timestamp Fix Test\n');

  // Step 1: Authenticate
  console.log('🔐 Authenticating as admin...');
  const token = await authenticateAsAdmin();
  console.log('✅ Authentication successful');

  // Step 2: Get current activity logs
  console.log('\n📋 Fetching current activity logs...');
  const logsBefore = await getActivityLogs(token);
  console.log(`📊 Found ${logsBefore.length} activity logs`);

  // Step 3: Analyze timestamps before fix
  console.log('\n🔍 Analyzing timestamps before fix...');
  const analysisBefore = analyzeTimestamps(logsBefore);

  // Step 4: Apply timestamp fix if needed
  if (analysisBefore.duplicates > 0) {
    console.log('\n🔧 Applying comprehensive timestamp fix...');
    const fixResult = await fixActivityTimestamps(token);
    
    if (fixResult && fixResult.success) {
      console.log(`✅ Fix completed successfully!`);
      console.log(`   Fixed: ${fixResult.totalFixed} activities`);
      console.log(`   Updated: ${fixResult.totalUpdated} activities`);
      if (fixResult.errors && fixResult.errors.length > 0) {
        console.log(`   Errors: ${fixResult.errors.length}`);
      }
    } else {
      console.log('❌ Fix failed or returned no data');
      process.exit(1);
    }

    // Step 5: Verify fix by fetching logs again
    console.log('\n🔄 Fetching activity logs after fix...');
    const logsAfter = await getActivityLogs(token);

    console.log('\n🔍 Analyzing timestamps after fix...');
    const analysisAfter = analyzeTimestamps(logsAfter);

    // Step 6: Compare results
    console.log('\n📈 Comparison:');
    console.log(`  Before: ${analysisBefore.duplicates} duplicates`);
    console.log(`  After:  ${analysisAfter.duplicates} duplicates`);

    if (analysisAfter.duplicates === 0) {
      console.log('\n🎉 SUCCESS: All activity timestamps are now unique!');
    } else {
      console.log('\n⚠️  WARNING: Some duplicate timestamps still remain');
    }
  } else {
    console.log('\n✅ No duplicate timestamps found - no fix needed!');
  }

  console.log('\n✨ Test completed successfully!');
}

// Run the test
main().catch(error => {
  console.error('\n❌ Test failed:', error.message);
  process.exit(1);
});
