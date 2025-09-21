const defineModels = require('./postgresql-models');

// Initialize all models and associations
function initializeModels(sequelize) {
  // Define all models
  const models = defineModels(sequelize);
  
  // Set up associations
  Object.keys(models).forEach(modelName => {
    if (models[modelName].associate) {
      models[modelName].associate(models);
    }
  });
  
  // Attach models to sequelize instance for easy access
  sequelize.models = models;
  
  return models;
}

module.exports = {
  initializeModels,
  defineModels
};
