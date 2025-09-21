const { Sequelize, DataTypes } = require('sequelize');

// Database connection
const sequelize = new Sequelize(
  process.env.DB_NAME || 'file_manager',
  process.env.DB_USER || 'file_manager_user',
  process.env.DB_PASSWORD || 'secure_password_123',
  {
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    dialect: 'postgres',
    logging: false
  }
);

// Define Models
const Department = sequelize.define('Department', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  name: { type: DataTypes.STRING, allowNull: false }
});

const User = sequelize.define('User', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  name: { type: DataTypes.STRING, allowNull: false },
  email: { type: DataTypes.STRING, allowNull: false, unique: true },
  password: { type: DataTypes.STRING, allowNull: false },
  role: { type: DataTypes.ENUM('admin', 'user'), defaultValue: 'user' }
});

const Folder = sequelize.define('Folder', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  name: { type: DataTypes.STRING, allowNull: false },
  path: { type: DataTypes.STRING, allowNull: false },
  full_path: { type: DataTypes.STRING, allowNull: false }
});

const File = sequelize.define('File', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  name: { type: DataTypes.STRING, allowNull: false },
  type: { type: DataTypes.STRING, allowNull: false },
  size: { type: DataTypes.BIGINT, allowNull: false },
  path: { type: DataTypes.STRING, allowNull: false }
});

// Define Relationships
User.belongsTo(Department, { foreignKey: 'department_id' });
Folder.belongsTo(User, { foreignKey: 'user_id' });
Folder.belongsTo(Folder, { as: 'parent', foreignKey: 'parent_id' });
File.belongsTo(User, { foreignKey: 'user_id' });
File.belongsTo(Folder, { foreignKey: 'folder_id' });

// Initialize Database
async function initDatabase() {
  try {
    await sequelize.authenticate();
    console.log('Database connection established successfully.');
    
    await sequelize.sync({ force: true });
    console.log('Database tables created successfully.');
    
    // Seed data
    const depts = await Department.bulkCreate([
      { name: 'Engineering' },
      { name: 'Marketing' },
      { name: 'Sales' }
    ]);
    
    await User.bulkCreate([
      {
        name: 'John Doe',
        email: 'john@example.com',
        password: 'password123', // In production, hash this
        role: 'admin',
        department_id: depts[0].id
      },
      {
        name: 'Jane Smith',
        email: 'jane@example.com',
        password: 'password123',
        role: 'user',
        department_id: depts[1].id
      }
    ]);
    
    console.log('Database seeded successfully.');
    process.exit(0);
  } catch (error) {
    console.error('Database initialization failed:', error);
    process.exit(1);
  }
}

initDatabase();
