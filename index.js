import express, { application } from 'express';
import cors from 'cors';
import 'dotenv/config';
import { MongoClient, ObjectId } from 'mongodb';
import Stripe from 'stripe';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY)

const app = express();
const port = process.env.PORT || 5000;

// middleware
app.use(express.json());
app.use(cors());

const client = new MongoClient(process.env.MONGODB_URI);

export async function connectToMongoDB() {
  try {
    await client.connect();
    console.log("You successfully connected to MongoDB!");
    return client;
  } catch (err) {
    console.dir(err);
  }
}

const connectedClient = await connectToMongoDB();
const database = connectedClient.db("hireloopdb");
const users = database.collection("user");
const jobs = database.collection("jobs");
const applications = database.collection("applications");
const payments = database.collection("payments");


app.get('/', (req, res) => {
  res.send('hire loop is looping')
})

app.get('/users', async (req, res) => {
  const cursor = users.find({});
  const result = await cursor.toArray();
  res.send(result);
})

app.get('/jobs', async (req, res) => {
  const query = {}

  if (req.query) {
    if (req.query.jobType) {
      query.jobType = req.query.jobType
    }

    if (req.query.isRemote) {
      query.isRemote = req.query.isRemote === 'true';
    }
  }

  const cursor = jobs.find(query);
  const result = await cursor.toArray();
  res.send(result);
})

app.get('/jobs/:id', async (req, res) => {
  const id = req.params.id;
  const query = { _id: new ObjectId(id) };
  const result = await jobs.findOne(query);
  res.send(result);
})

app.post('/jobs', async (req, res) => {
  const job = req.body;
  const result = await jobs.insertOne(job);
  res.send(result);
})

app.delete('/jobs/:id', async (req, res) => {
  const id = req.params.id;
  const query = { _id: new ObjectId(id) };
  const result = await jobs.deleteOne(query);
  res.send(result);
})

app.get('/application', async (req, res) => {
  const cursor = applications.find({});
  const result = await cursor.toArray();
  res.send(result);
})

app.post('/application/:id', async (req, res) => {
  try {
    const jobId = req.params.id;
    const { userId, name, email } = req.body;

    const job = await application.findOne({
      _id: new ObjectId(jobId),
    });

    if (!job) {
      return res.status(404).send({
        message: "Job not found",
      });
    }

    const applicationData = {
      jobId: new ObjectId(jobId),
      userId: new ObjectId(userId),
      applicant: { name, email }
    };

    const result = await application.insertOne(applicationData);

    res.status(201).send({
      success: true,
      message: "Application submitted successfully",
      applicationId: result.insertedId,
    });
  } catch (error) {
    console.log(error);
  }

})

app.post('payments/checkout-verify', async (req, res) => {
  const { sessionId } = req.body;
  const {
    status,
    payment_status,
    customer_email,
    metadata,
    payment_intent
  } = await stripe.checkout.sessions.retrieve(sessionId);

  if (status === "complete" && payment_status === "paid") {

    const payment = {
      sessionId,
      status,
      payment_status,
      customer_email,
      userId: metadata.userId,
      payment_date: new Date(),
      payment_intent
    }

    const result = await payments.insertOne(payment);

    const query = { _id: new ObjectId(metadata.userId) }

    const updatedDoc = {
      $set: {
        premium: true,
      }
    }

    const updateResult = await users.updateOne({
      query,
      updatedDoc,
    })

    res.send(result);
    return;
  }

  res.send({ success: false, message: "Payment verification failed." })
})

app.listen(port, () => {
  console.log(`hire loop is running on port ${port}`)
})