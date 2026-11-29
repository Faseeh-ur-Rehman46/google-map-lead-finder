<!DOCTYPE html>
<html>
<head>
<title> Welcome to my Profile </title>
</head>
<form action ="/action.php">
<input type = "text" placeholder ="username">
<input type ="password" placeholder ="password">

<input type ="radio" value="class XI" name="class">Class XI
<input type ="radio" value="class XII" name="class">Class XII
