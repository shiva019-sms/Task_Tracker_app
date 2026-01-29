const AWS = require('aws-sdk');
const docClient = new AWS.DynamoDB.DocumentClient();
const crypto = require('crypto');

const TABLE_NAME = process.env.TASKS_TABLE;

exports.handler = async (event) => {
    try {
        const body = JSON.parse(event.body);

        if (!body.task_name || !body.deadline) {
            return {
                statusCode: 400,
                body: JSON.stringify({ error: 'Missing required fields' })
            };
        }

        const newTask = {
            task_id: crypto.randomUUID(), // Node 16+
            user_id: 'user_demo', // Placeholder or from auth context
            task_name: body.task_name,
            description: body.description || '',
            status: body.status || 'pending',
            deadline: body.deadline,
            color: body.color || 'blue',
            created_at: new Date().toISOString()
        };

        const params = {
            TableName: TABLE_NAME,
            Item: newTask
        };

        await docClient.put(params).promise();

        return {
            statusCode: 201,
            headers: {
                "Content-Type": "application/json",
                "Access-Control-Allow-Origin": "*"
            },
            body: JSON.stringify(newTask)
        };
    } catch (err) {
        console.error(err);
        return {
            statusCode: 500,
            headers: {
                "Content-Type": "application/json",
                "Access-Control-Allow-Origin": "*"
            },
            body: JSON.stringify({ error: 'Could not create task' })
        };
    }
};
