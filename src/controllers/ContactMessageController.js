const { ContactMessage, User } = require('../models');
const { Op } = require('sequelize');

class ContactMessageController {
  // Get all contact messages with pagination and filtering
  static async getAllMessages(req, res) {
    try {
      const { 
        page = 1, 
        limit = 10, 
        search = '', 
        status = '', 
        priority = '',
        sortBy = 'created_at', 
        sortOrder = 'DESC' 
      } = req.query;

      const offset = (page - 1) * limit;
      const whereClause = {};

      // Add search filter
      if (search) {
        whereClause[Op.or] = [
          { name: { [Op.iLike]: `%${search}%` } },
          { email: { [Op.iLike]: `%${search}%` } },
          { phone: { [Op.iLike]: `%${search}%` } },
          { subject: { [Op.iLike]: `%${search}%` } },
          { message: { [Op.iLike]: `%${search}%` } }
        ];
      }

      // Add status filter
      if (status && status !== 'all') {
        whereClause.status = status;
      }

      // Add priority filter
      if (priority && priority !== 'all') {
        whereClause.priority = priority;
      }

      const { count, rows: messages } = await ContactMessage.findAndCountAll({
        where: whereClause,
        include: [
          {
            model: User,
            as: 'user',
            attributes: ['id', 'username', 'email', 'first_name', 'last_name'],
            required: false
          },
          {
            model: User,
            as: 'repliedBy',
            attributes: ['id', 'username', 'first_name', 'last_name'],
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
          messages,
          pagination: {
            currentPage: parseInt(page),
            totalPages,
            totalItems: count,
            itemsPerPage: parseInt(limit)
          }
        }
      });
    } catch (error) {
      console.error('Error fetching messages:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching messages',
        error: error.message
      });
    }
  }

  // Get single message by ID
  static async getMessageById(req, res) {
    try {
      const { id } = req.params;

      const message = await ContactMessage.findByPk(id, {
        include: [
          {
            model: User,
            as: 'user',
            attributes: ['id', 'username', 'email', 'first_name', 'last_name', 'phone']
          },
          {
            model: User,
            as: 'repliedBy',
            attributes: ['id', 'username', 'first_name', 'last_name']
          }
        ]
      });

      if (!message) {
        return res.status(404).json({
          success: false,
          message: 'Message not found'
        });
      }

      // Mark as read if not already read
      if (!message.is_read) {
        await message.update({ is_read: true });
      }

      res.json({
        success: true,
        data: message
      });
    } catch (error) {
      console.error('Error fetching message:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching message',
        error: error.message
      });
    }
  }

  // Create new contact message (from contact form)
  static async createMessage(req, res) {
    try {
      const { name, email, phone, subject, message, user_id } = req.body;

      const contactMessage = await ContactMessage.create({
        name,
        email,
        phone,
        subject,
        message,
        user_id: user_id || null,
        status: 'new',
        priority: 'medium'
      });

      res.status(201).json({
        success: true,
        message: 'Message sent successfully',
        data: contactMessage
      });
    } catch (error) {
      console.error('Error creating message:', error);
      res.status(500).json({
        success: false,
        message: 'Error sending message',
        error: error.message
      });
    }
  }

  // Update message status and priority
  static async updateMessage(req, res) {
    try {
      const { id } = req.params;
      const { status, priority, admin_reply } = req.body;
      const adminId = req.user ? req.user.id : null;

      const message = await ContactMessage.findByPk(id);
      if (!message) {
        return res.status(404).json({
          success: false,
          message: 'Message not found'
        });
      }

      const updateData = {};
      
      if (status) updateData.status = status;
      if (priority) updateData.priority = priority;
      if (admin_reply) {
        updateData.admin_reply = admin_reply;
        updateData.replied_at = new Date();
        updateData.replied_by = adminId;
      }

      await message.update(updateData);

      // Fetch updated message with associations
      const updatedMessage = await ContactMessage.findByPk(id, {
        include: [
          {
            model: User,
            as: 'user',
            attributes: ['id', 'username', 'email', 'first_name', 'last_name']
          },
          {
            model: User,
            as: 'repliedBy',
            attributes: ['id', 'username', 'first_name', 'last_name']
          }
        ]
      });

      res.json({
        success: true,
        message: 'Message updated successfully',
        data: updatedMessage
      });
    } catch (error) {
      console.error('Error updating message:', error);
      res.status(500).json({
        success: false,
        message: 'Error updating message',
        error: error.message
      });
    }
  }

  // Delete message
  static async deleteMessage(req, res) {
    try {
      const { id } = req.params;

      const message = await ContactMessage.findByPk(id);
      if (!message) {
        return res.status(404).json({
          success: false,
          message: 'Message not found'
        });
      }

      await message.destroy();

      res.json({
        success: true,
        message: 'Message deleted successfully'
      });
    } catch (error) {
      console.error('Error deleting message:', error);
      res.status(500).json({
        success: false,
        message: 'Error deleting message',
        error: error.message
      });
    }
  }

  // Get message statistics for dashboard
  static async getMessageStats(req, res) {
    try {
      const totalMessages = await ContactMessage.count();
      const newMessages = await ContactMessage.count({ where: { status: 'new' } });
      const inProgressMessages = await ContactMessage.count({ where: { status: 'in_progress' } });
      const resolvedMessages = await ContactMessage.count({ where: { status: 'resolved' } });
      const highPriorityMessages = await ContactMessage.count({ where: { priority: 'high' } });
      const urgentMessages = await ContactMessage.count({ where: { priority: 'urgent' } });

      res.json({
        success: true,
        data: {
          total: totalMessages,
          new: newMessages,
          in_progress: inProgressMessages,
          resolved: resolvedMessages,
          high_priority: highPriorityMessages,
          urgent: urgentMessages
        }
      });
    } catch (error) {
      console.error('Error fetching message stats:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching message statistics',
        error: error.message
      });
    }
  }

  // Mark multiple messages as read
  static async markAsRead(req, res) {
    try {
      const { messageIds } = req.body;

      await ContactMessage.update(
        { is_read: true },
        { where: { id: { [Op.in]: messageIds } } }
      );

      res.json({
        success: true,
        message: 'Messages marked as read'
      });
    } catch (error) {
      console.error('Error marking messages as read:', error);
      res.status(500).json({
        success: false,
        message: 'Error marking messages as read',
        error: error.message
      });
    }
  }
}

module.exports = ContactMessageController;

