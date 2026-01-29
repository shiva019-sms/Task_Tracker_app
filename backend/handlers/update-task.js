const AWS = require('aws-sdk');
const docClient = new AWS.DynamoDB.DocumentClient();

const TABLE_NAME = process.env.TASKS_TABLE;

exports.handler = async (event) => {
    try {
        const taskId = event.pathParameters.task_id;
        const body = JSON.parse(event.body);

        // Build Update Expression
        // Simplified for demo: explicitly updating fields
        const params = {
            TableName: TABLE_NAME,
            Key: { task_id: taskId },
            UpdateExpression: "set task_name = :n, description = :d, #st = :s, color = :c",
            ExpressionAttributeNames: {
                "#st": "status" // 'status' is a reserved word
            },
            ExpressionAttributeValues: {
                ":n": body.task_name,
                ":d": body.description,
                ":s": body.status,
                ":c": body.color
            },
            ReturnValues: "ALL_NEW"
        };

        const result = await docClient.update(params).promise();

        return {
            statusCode: 200,
            headers: {
                "Content-Type": "application/json",
                "Access-Control-Allow-Origin": "*"
            },
            body: JSON.stringify(result.Attributes)
        };
    } catch (err) {
        console.error(err);
        return {
            statusCode: 500,
            headers: {
                "Content-Type": "application/json",
                "Access-Control-Allow-Origin": "*"
            },
            body: JSON.stringify({ error: 'Could not update task' })
        };
    }
};
