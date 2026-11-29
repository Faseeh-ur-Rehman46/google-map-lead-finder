<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Welcome to my Profile</title>
</head>
<body>
    <form action="/action.php">
        <input type="text" placeholder="username">
        <input type="password" placeholder="password">

        <input type="radio" value="class XI" name="class">Class XI
        <input type="radio" value="class XII" name="class">Class XII
    </form>
</body>
</html>
