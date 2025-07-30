const { Category, Product } = require('../models');
const { Op } = require('sequelize');

class CategoryController {
  // Get all categories
  static async getAllCategories(req, res) {
    try {
      const categories = await Category.findAll({
        include: [
          {
            model: Product,
            as: 'products',
            attributes: ['id'],
            required: false
          }
        ],
        order: [['name', 'ASC']]
      });

      // Add product count to each category
      const categoriesWithCount = categories.map(category => ({
        ...category.toJSON(),
        product_count: category.products ? category.products.length : 0
      }));

      res.json({
        success: true,
        data: categoriesWithCount
      });
    } catch (error) {
      console.error('Error fetching categories:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching categories',
        error: error.message
      });
    }
  }

  // Get single category by ID
  static async getCategoryById(req, res) {
    try {
      const { id } = req.params;

      const category = await Category.findByPk(id, {
        include: [
          {
            model: Product,
            as: 'products',
            attributes: ['id', 'name', 'model', 'price', 'main_image']
          }
        ]
      });

      if (!category) {
        return res.status(404).json({
          success: false,
          message: 'Category not found'
        });
      }

      res.json({
        success: true,
        data: category
      });
    } catch (error) {
      console.error('Error fetching category:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching category',
        error: error.message
      });
    }
  }

  // Create new category
  static async createCategory(req, res) {
    try {
      const { name, description } = req.body;

      // Generate slug from name
      const slug = name.toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');

      // Handle uploaded image
      let imageUrl = null;
      if (req.file) {
        imageUrl = `/uploads/categories/${req.file.filename}`;
      }

      const category = await Category.create({
        name,
        slug,
        description,
        image: imageUrl
      });

      res.status(201).json({
        success: true,
        message: 'Category created successfully',
        data: category
      });
    } catch (error) {
      console.error('Error creating category:', error);
      res.status(500).json({
        success: false,
        message: 'Error creating category',
        error: error.message
      });
    }
  }

  // Update category
  static async updateCategory(req, res) {
    try {
      const { id } = req.params;
      const { name, description, is_active } = req.body;

      const category = await Category.findByPk(id);
      if (!category) {
        return res.status(404).json({
          success: false,
          message: 'Category not found'
        });
      }

      // Generate new slug if name changed
      let slug = category.slug;
      if (name && name !== category.name) {
        slug = name.toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '');
      }

      // Handle uploaded image
      let imageUrl = category.image;
      if (req.file) {
        imageUrl = `/uploads/categories/${req.file.filename}`;
      }

      await category.update({
        name: name || category.name,
        slug,
        description: description || category.description,
        image: imageUrl,
        is_active: is_active !== undefined ? is_active : category.is_active
      });

      res.json({
        success: true,
        message: 'Category updated successfully',
        data: category
      });
    } catch (error) {
      console.error('Error updating category:', error);
      res.status(500).json({
        success: false,
        message: 'Error updating category',
        error: error.message
      });
    }
  }

  // Delete category
  static async deleteCategory(req, res) {
    try {
      const { id } = req.params;

      const category = await Category.findByPk(id);
      if (!category) {
        return res.status(404).json({
          success: false,
          message: 'Category not found'
        });
      }

      // Check if category has products
      const productCount = await Product.count({
        where: { category_id: id }
      });

      if (productCount > 0) {
        return res.status(400).json({
          success: false,
          message: `Cannot delete category. It has ${productCount} products associated with it.`
        });
      }

      await category.destroy();

      res.json({
        success: true,
        message: 'Category deleted successfully'
      });
    } catch (error) {
      console.error('Error deleting category:', error);
      res.status(500).json({
        success: false,
        message: 'Error deleting category',
        error: error.message
      });
    }
  }
}

module.exports = CategoryController;

