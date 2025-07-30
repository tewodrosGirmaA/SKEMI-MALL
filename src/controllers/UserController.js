const { User, ContactMessage } = require('../models');
const { Op } = require('sequelize');
const bcrypt = require('bcrypt');

class UserController {
  // Get all users with pagination and filtering
  static async getAllUsers(req, res) {
    try {
      const { 
        page = 1, 
        limit = 10, 
        search = '', 
        role = '', 
        sortBy = 'created_at', 
        sortOrder = 'DESC' 
      } = req.query;

      const offset = (page - 1) * limit;
      const whereClause = {};

      // Add search filter
      if (search) {
        whereClause[Op.or] = [
          { username: { [Op.iLike]: `%${search}%` } },
          { email: { [Op.iLike]: `%${search}%` } },
          { first_name: { [Op.iLike]: `%${search}%` } },
          { last_name: { [Op.iLike]: `%${search}%` } },
          { phone: { [Op.iLike]: `%${search}%` } }
        ];
      }

      // Add role filter
      if (role && role !== 'all') {
        whereClause.role = role;
      }

      const { count, rows: users } = await User.findAndCountAll({
        where: whereClause,
        attributes: { exclude: ['password'] }, // Don't return passwords
        include: [
          {
            model: ContactMessage,
            as: 'messages',
            attributes: ['id', 'subject', 'status', 'created_at'],
            required: false
          }
        ],
        order: [[sortBy, sortOrder]],
        limit: parseInt(limit),
        offset: parseInt(offset)
      });

      const totalPages = Math.ceil(count / limit);

      res.json({
        success: true,
        data: {
          users,
          pagination: {
            currentPage: parseInt(page),
            totalPages,
            totalItems: count,
            itemsPerPage: parseInt(limit)
          }
        }
      });
    } catch (error) {
      console.error('Error fetching users:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching users',
        error: error.message
      });
    }
  }

  // Get single user by ID
  static async getUserById(req, res) {
    try {
      const { id } = req.params;

      const user = await User.findByPk(id, {
        attributes: { exclude: ['password'] },
        include: [
          {
            model: ContactMessage,
            as: 'messages',
            attributes: ['id', 'subject', 'message', 'status', 'priority', 'created_at'],
            order: [['created_at', 'DESC']]
          }
        ]
      });

      if (!user) {
        return res.status(404).json({
          success: false,
          message: 'User not found'
        });
      }

      res.json({
        success: true,
        data: user
      });
    } catch (error) {
      console.error('Error fetching user:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching user',
        error: error.message
      });
    }
  }

  // Create new user
  static async createUser(req, res) {
    try {
      const {
        username,
        email,
        password,
        first_name,
        last_name,
        phone,
        role,
        newsletter_subscribed
      } = req.body;

      // Check if username or email already exists
      const existingUser = await User.findOne({
        where: {
          [Op.or]: [
            { username },
            { email }
          ]
        }
      });

      if (existingUser) {
        return res.status(400).json({
          success: false,
          message: 'Username or email already exists'
        });
      }

      const user = await User.create({
        username,
        email,
        password,
        first_name,
        last_name,
        phone,
        role: role || 'user',
        newsletter_subscribed: newsletter_subscribed || false
      });

      // Return user without password
      const { password: _, ...userWithoutPassword } = user.toJSON();

      res.status(201).json({
        success: true,
        message: 'User created successfully',
        data: userWithoutPassword
      });
    } catch (error) {
      console.error('Error creating user:', error);
      res.status(500).json({
        success: false,
        message: 'Error creating user',
        error: error.message
      });
    }
  }

  // Update user
  static async updateUser(req, res) {
    try {
      const { id } = req.params;
      const {
        username,
        email,
        password,
        first_name,
        last_name,
        phone,
        role,
        is_active,
        newsletter_subscribed
      } = req.body;

      const user = await User.findByPk(id);
      if (!user) {
        return res.status(404).json({
          success: false,
          message: 'User not found'
        });
      }

      // Check if username or email already exists (excluding current user)
      if (username || email) {
        const whereClause = {
          id: { [Op.ne]: id }
        };

        if (username && email) {
          whereClause[Op.or] = [
            { username },
            { email }
          ];
        } else if (username) {
          whereClause.username = username;
        } else if (email) {
          whereClause.email = email;
        }

        const existingUser = await User.findOne({ where: whereClause });
        if (existingUser) {
          return res.status(400).json({
            success: false,
            message: 'Username or email already exists'
          });
        }
      }

      const updateData = {};
      if (username) updateData.username = username;
      if (email) updateData.email = email;
      if (first_name) updateData.first_name = first_name;
      if (last_name) updateData.last_name = last_name;
      if (phone) updateData.phone = phone;
      if (role) updateData.role = role;
      if (is_active !== undefined) updateData.is_active = is_active;
      if (newsletter_subscribed !== undefined) updateData.newsletter_subscribed = newsletter_subscribed;

      // Hash password if provided
      if (password) {
        const salt = await bcrypt.genSalt(10);
        updateData.password = await bcrypt.hash(password, salt);
      }

      await user.update(updateData);

      // Return updated user without password
      const { password: _, ...userWithoutPassword } = user.toJSON();

      res.json({
        success: true,
        message: 'User updated successfully',
        data: userWithoutPassword
      });
    } catch (error) {
      console.error('Error updating user:', error);
      res.status(500).json({
        success: false,
        message: 'Error updating user',
        error: error.message
      });
    }
  }

  // Delete user
  static async deleteUser(req, res) {
    try {
      const { id } = req.params;

      const user = await User.findByPk(id);
      if (!user) {
        return res.status(404).json({
          success: false,
          message: 'User not found'
        });
      }

      // Don't allow deleting admin users
      if (user.role === 'admin') {
        return res.status(400).json({
          success: false,
          message: 'Cannot delete admin users'
        });
      }

      // Check if user has messages
      const messageCount = await ContactMessage.count({
        where: { user_id: id }
      });

      if (messageCount > 0) {
        // Instead of deleting, deactivate the user
        await user.update({ is_active: false });
        res.json({
          success: true,
          message: 'User deactivated successfully (user has associated messages)'
        });
      } else {
        await user.destroy();
        res.json({
          success: true,
          message: 'User deleted successfully'
        });
      }
    } catch (error) {
      console.error('Error deleting user:', error);
      res.status(500).json({
        success: false,
        message: 'Error deleting user',
        error: error.message
      });
    }
  }

  // Get user statistics for dashboard
  static async getUserStats(req, res) {
    try {
      const totalUsers = await User.count();
      const activeUsers = await User.count({ where: { is_active: true } });
      const adminUsers = await User.count({ where: { role: 'admin' } });
      const regularUsers = await User.count({ where: { role: 'user' } });
      const newsletterSubscribers = await User.count({ where: { newsletter_subscribed: true } });

      // Get recent registrations (last 30 days)
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      const recentRegistrations = await User.count({
        where: {
          created_at: {
            [Op.gte]: thirtyDaysAgo
          }
        }
      });

      res.json({
        success: true,
        data: {
          total: totalUsers,
          active: activeUsers,
          admins: adminUsers,
          regular: regularUsers,
          newsletter_subscribers: newsletterSubscribers,
          recent_registrations: recentRegistrations
        }
      });
    } catch (error) {
      console.error('Error fetching user stats:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching user statistics',
        error: error.message
      });
    }
  }
}

module.exports = UserController;

